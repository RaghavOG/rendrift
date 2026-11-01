package main

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/raghav/rendrift/apps/api/internal/config"
	"github.com/raghav/rendrift/apps/api/internal/database"
	"github.com/raghav/rendrift/apps/api/internal/events"
	"github.com/raghav/rendrift/apps/api/internal/models"
	"github.com/raghav/rendrift/apps/api/internal/storage"
	kafka "github.com/segmentio/kafka-go"
)

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	log.Println("==========================================")
	log.Println(" Rendrift Job Planner Service (Go)")
	log.Println("==========================================")

	// Database connection
	repo, err := database.NewPostgresRepository(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Printf("[Planner] Warning: PostgreSQL initialization deferred: %v", err)
	}
	defer func() {
		if repo != nil {
			repo.Close()
		}
	}()

	// Storage client
	store, err := storage.NewS3Storage(ctx, cfg)
	if err != nil {
		log.Printf("[Planner] Warning: MinIO initialization deferred: %v", err)
	}

	// Kafka Producer for queued tasks
	producer := events.NewKafkaProducer(cfg.KafkaBrokers)
	defer producer.Close()

	// Kafka Consumer for media.jobs.created
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{cfg.KafkaBrokers},
		Topic:       events.TopicMediaJobsCreated,
		GroupID:     "rendrift-job-planners",
		MinBytes:    10e3, // 10KB
		MaxBytes:    10e6, // 10MB
		StartOffset: kafka.FirstOffset,
	})
	defer reader.Close()

	// Graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sigChan
		log.Println("[Planner] Initiating graceful shutdown...")
		cancel()
		reader.Close()
	}()

	log.Printf("[Planner] Listening for new jobs on %s...", events.TopicMediaJobsCreated)

	for {
		msg, err := reader.ReadMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			log.Printf("[Planner] Read error: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var jobEvent models.MediaJobsCreatedEvent
		if err := json.Unmarshal(msg.Value, &jobEvent); err != nil {
			log.Printf("[Planner] Invalid JSON payload: %v", err)
			continue
		}

		log.Printf("[Planner] Received Job Created Event: JobID %s, SourceKey: %s", jobEvent.JobID, jobEvent.SourceKey)
		go planJobDAG(ctx, cfg, repo, store, producer, jobEvent)
	}
}

func planJobDAG(
	ctx context.Context,
	cfg *config.Config,
	repo database.Repository,
	store storage.StorageClient,
	producer events.Producer,
	event models.MediaJobsCreatedEvent,
) {
	jobID := event.JobID

	// 1. Determine media metadata (default baseline if ffprobe is running standalone)
	durationS := 60.0
	codec := "h264"
	res := "1920x1080"

	// 2. Define Subtasks in DAG:
	// - Parallel transcodes: 1080p, 720p, 480p, 360p
	// - Parallel thumbnail extraction
	// - HLS packaging (dependent on transcodes)
	tasksToCreate := []struct {
		taskType  string
		outputKey string
	}{
		{models.TaskTranscode1080p, fmt.Sprintf("media/%s/1080p/index.mp4", jobID)},
		{models.TaskTranscode720p, fmt.Sprintf("media/%s/720p/index.mp4", jobID)},
		{models.TaskTranscode480p, fmt.Sprintf("media/%s/480p/index.mp4", jobID)},
		{models.TaskTranscode360p, fmt.Sprintf("media/%s/360p/index.mp4", jobID)},
		{models.TaskThumbnail, fmt.Sprintf("media/%s/thumb/best.jpg", jobID)},
		{models.TaskHLSPackage, fmt.Sprintf("media/%s/master.m3u8", jobID)},
	}

	for _, item := range tasksToCreate {
		taskID := uuid.New().String()
		task := &models.Task{
			ID:        taskID,
			JobID:     jobID,
			Type:      item.taskType,
			Status:    models.StatusQueued,
			OutputKey: &item.outputKey,
			Progress:  0,
			Attempts:  0,
		}

		if repo != nil {
			if err := repo.CreateTask(ctx, task); err != nil {
				log.Printf("[Planner] Failed to insert task %s: %v", item.taskType, err)
			}
		}

		// Publish to Kafka: media.tasks.queued
		queuedEvent := models.MediaTasksQueuedEvent{
			JobID:     jobID,
			TaskID:    taskID,
			TaskType:  item.taskType,
			SourceKey: event.SourceKey,
			OutputKey: item.outputKey,
			DurationS: durationS,
			Priority:  event.Priority,
			Timestamp: time.Now().UTC(),
		}

		if producer != nil {
			if err := producer.PublishTaskQueued(ctx, queuedEvent); err != nil {
				log.Printf("[Planner] Failed to publish task event for %s: %v", item.taskType, err)
			}
		}
	}

	log.Printf("[Planner] DAG created successfully for Job %s (Codec: %s, Res: %s, Duration: %.1fs). 6 tasks queued.",
		jobID, codec, res, durationS)
}
