package main

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/raghav/rendrift/apps/api/internal/config"
	"github.com/raghav/rendrift/apps/api/internal/database"
	"github.com/raghav/rendrift/apps/api/internal/events"
	"github.com/raghav/rendrift/apps/api/internal/models"
	"github.com/raghav/rendrift/apps/api/internal/queue"
	"github.com/raghav/rendrift/apps/api/internal/storage"
	"github.com/raghav/rendrift/apps/api/internal/transcoder"
	"github.com/redis/go-redis/v9"
	kafka "github.com/segmentio/kafka-go"
)

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	log.Println("==========================================")
	log.Println(" Rendrift Transcoding Worker (Go + FFmpeg)")
	log.Println("==========================================")

	// Database connection
	repo, err := database.NewPostgresRepository(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Printf("[Worker] Warning: PostgreSQL initialization deferred: %v", err)
	}
	defer func() {
		if repo != nil {
			repo.Close()
		}
	}()

	// Storage client
	store, err := storage.NewS3Storage(ctx, cfg)
	if err != nil {
		log.Printf("[Worker] Warning: MinIO initialization deferred: %v", err)
	}

	// Redis connection & Heartbeat signaling
	workerID := fmt.Sprintf("worker-%s", uuid.New().String()[:8])
	var rdb *redis.Client
	if cfg.RedisURL != "" {
		opt, err := redis.ParseURL(cfg.RedisURL)
		if err == nil {
			rdb = redis.NewClient(opt)
			heartbeat := queue.NewHeartbeatManager(rdb, workerID)
			heartbeat.Start(ctx)
		}
	}

	// Kafka Producer for progress and completion events
	producer := events.NewKafkaProducer(cfg.KafkaBrokers)
	defer producer.Close()

	// Kafka Consumer for media.tasks.queued
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:  []string{cfg.KafkaBrokers},
		Topic:    events.TopicMediaTasksQueued,
		GroupID:  "rendrift-transcode-workers",
		MinBytes: 10e3,
		MaxBytes: 10e6,
	})
	defer reader.Close()

	// Graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sigChan
		log.Println("[Worker] Initiating graceful shutdown...")
		cancel()
		reader.Close()
	}()

	log.Printf("[Worker] Listening for transcoding tasks on %s...", events.TopicMediaTasksQueued)

	for {
		msg, err := reader.ReadMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			log.Printf("[Worker] Read error: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var taskEvent models.MediaTasksQueuedEvent
		if err := json.Unmarshal(msg.Value, &taskEvent); err != nil {
			log.Printf("[Worker] Invalid JSON payload: %v", err)
			continue
		}

		// Only handle video transcode tasks (thumbnails are handled by Python sidecar, packaging by packager)
		if strings.HasPrefix(taskEvent.TaskType, "transcode_") {
			log.Printf("[Worker] Picked up task %s for Job %s (Tier: %s)", taskEvent.TaskID, taskEvent.JobID, taskEvent.TaskType)
			processTranscodeTask(ctx, cfg, repo, store, producer, taskEvent)
		}
	}
}

func processTranscodeTask(
	ctx context.Context,
	cfg *config.Config,
	repo database.Repository,
	store storage.StorageClient,
	producer events.Producer,
	task models.MediaTasksQueuedEvent,
) {
	startTime := time.Now()
	profile, exists := transcoder.Profiles[task.TaskType]
	if !exists {
		log.Printf("[Worker] Unknown transcode profile: %s", task.TaskType)
		return
	}

	// 1. Open streaming download from MinIO
	sourceStream, err := store.StreamDownload(ctx, cfg.MinioBucket, task.SourceKey)
	if err != nil {
		handleTaskFailure(ctx, repo, producer, task, fmt.Sprintf("failed to stream source: %v", err))
		return
	}
	defer sourceStream.Close()

	// 2. Set up streaming pipe for output back to MinIO (io.Pipe)
	pipeReader, pipeWriter := io.Pipe()

	// Launch upload goroutine
	uploadErrChan := make(chan error, 1)
	go func() {
		err := store.StreamUpload(ctx, cfg.MinioBucket, task.OutputKey, pipeReader, "video/mp4")
		pipeReader.CloseWithError(err)
		uploadErrChan <- err
	}()

	// 3. Define real-time progress callback
	onProgress := func(pct int, fps float64, timeSec float64) {
		// Emit progress to Kafka: media.tasks.progress
		progEvent := models.MediaTasksProgressEvent{
			JobID:     task.JobID,
			TaskID:    task.TaskID,
			TaskType:  task.TaskType,
			Pct:       pct,
			FPS:       fps,
			TimeSec:   timeSec,
			Timestamp: time.Now().UTC(),
		}
		if producer != nil {
			_ = producer.PublishTaskProgress(ctx, progEvent)
		}
		if repo != nil {
			_ = repo.UpdateTaskProgress(ctx, task.TaskID, pct)
		}
	}

	// 4. Stream through FFmpeg without buffering
	transcodeErr := transcoder.StreamTranscode(
		ctx,
		profile,
		sourceStream,
		pipeWriter,
		task.DurationS,
		onProgress,
	)

	_ = pipeWriter.Close()
	uploadErr := <-uploadErrChan

	if transcodeErr != nil {
		handleTaskFailure(ctx, repo, producer, task, fmt.Sprintf("transcode failed: %v", transcodeErr))
		return
	}
	if uploadErr != nil {
		handleTaskFailure(ctx, repo, producer, task, fmt.Sprintf("upload failed: %v", uploadErr))
		return
	}

	elapsedMs := time.Since(startTime).Milliseconds()
	log.Printf("[Worker] Completed task %s (%s) for Job %s in %dms!", task.TaskID, task.TaskType, task.JobID, elapsedMs)

	// 5. Update Postgres task status
	if repo != nil {
		_ = repo.CompleteTask(ctx, task.TaskID, task.OutputKey)
	}

	// 6. Emit Kafka completion event: media.tasks.completed
	completedEvent := models.MediaTasksCompletedEvent{
		JobID:      task.JobID,
		TaskID:     task.TaskID,
		TaskType:   task.TaskType,
		OutputKey:  task.OutputKey,
		DurationMs: elapsedMs,
		Timestamp:  time.Now().UTC(),
	}
	if producer != nil {
		_ = producer.PublishTaskCompleted(ctx, completedEvent)
	}
}

func handleTaskFailure(
	ctx context.Context,
	repo database.Repository,
	producer events.Producer,
	task models.MediaTasksQueuedEvent,
	errMsg string,
) {
	log.Printf("[Worker] Task Failed (%s): %s", task.TaskType, errMsg)
	if repo != nil {
		_ = repo.FailTask(ctx, task.TaskID, errMsg)
	}

	failedEvent := models.MediaTasksFailedEvent{
		JobID:     task.JobID,
		TaskID:    task.TaskID,
		TaskType:  task.TaskType,
		Error:     errMsg,
		Attempts:  1,
		Retryable: true,
		Timestamp: time.Now().UTC(),
	}
	if producer != nil {
		_ = producer.PublishTaskFailed(ctx, failedEvent)
	}
}
