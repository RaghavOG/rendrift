package main

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"log"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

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
	log.Println(" Rendrift HLS Packager Service (Go)")
	log.Println("==========================================")

	// Database connection
	repo, err := database.NewPostgresRepository(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Printf("[Packager] Warning: PostgreSQL initialization deferred: %v", err)
	}
	defer func() {
		if repo != nil {
			repo.Close()
		}
	}()

	// Storage client
	store, err := storage.NewS3Storage(ctx, cfg)
	if err != nil {
		log.Printf("[Packager] Warning: MinIO initialization deferred: %v", err)
	}

	// Kafka Producer for HLS completion
	producer := events.NewKafkaProducer(cfg.KafkaBrokers)
	defer producer.Close()

	// Kafka Consumer for media.tasks.completed
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:     []string{cfg.KafkaBrokers},
		Topic:       events.TopicMediaTasksCompleted,
		GroupID:     "rendrift-hls-packagers",
		MinBytes:    10e3,
		MaxBytes:    10e6,
		StartOffset: kafka.FirstOffset,
	})
	defer reader.Close()

	// Graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sigChan
		log.Println("[Packager] Initiating graceful shutdown...")
		cancel()
		reader.Close()
	}()

	log.Printf("[Packager] Listening for completion events on %s...", events.TopicMediaTasksCompleted)

	for {
		msg, err := reader.ReadMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			log.Printf("[Packager] Read error: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var event models.MediaTasksCompletedEvent
		if err := json.Unmarshal(msg.Value, &event); err != nil {
			log.Printf("[Packager] Invalid JSON payload: %v", err)
			continue
		}

		// Only check fan-in condition when transcode tasks complete
		if strings.HasPrefix(event.TaskType, "transcode_") {
			log.Printf("[Packager] Evaluating fan-in status for Job %s (Triggered by %s)", event.JobID, event.TaskType)
			checkAndPackageHLS(ctx, cfg, repo, store, producer, event.JobID)
		}
	}
}

// checkAndPackageHLS verifies if all resolution tiers are completed, then generates master.m3u8
func checkAndPackageHLS(
	ctx context.Context,
	cfg *config.Config,
	repo database.Repository,
	store storage.StorageClient,
	producer events.Producer,
	jobID string,
) {
	if repo == nil || store == nil {
		return
	}

	_, tasks, err := repo.GetJobWithTasks(ctx, jobID)
	if err != nil {
		log.Printf("[Packager] Failed to query tasks for Job %s: %v", jobID, err)
		return
	}

	// Required resolution tiers
	requiredTiers := map[string]bool{
		models.TaskTranscode1080p: false,
		models.TaskTranscode720p:  false,
		models.TaskTranscode480p:  false,
		models.TaskTranscode360p:  false,
	}

	var packagerTaskID string

	for _, t := range tasks {
		if t.Type == models.TaskHLSPackage {
			packagerTaskID = t.ID
		}
		if _, ok := requiredTiers[t.Type]; ok {
			if t.Status == models.StatusCompleted {
				requiredTiers[t.Type] = true
			}
		}
	}

	// Verify all tiers are completed
	for tier, completed := range requiredTiers {
		if !completed {
			log.Printf("[Packager] Job %s fan-in condition not met yet (Waiting on %s)", jobID, tier)
			return
		}
	}

	log.Printf("[Packager] ALL resolution tiers completed for Job %s! Generating HLS master.m3u8...", jobID)
	startTime := time.Now()

	// Generate HLS Master Manifest content
	masterPlaylist := fmt.Sprintf(`#EXTM3U
#EXT-X-VERSION:3

#EXT-X-STREAM-INF:BANDWIDTH=5000000,RESOLUTION=1920x1080,NAME="1080p"
1080p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=2800000,RESOLUTION=1280x720,NAME="720p"
720p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=1400000,RESOLUTION=854x480,NAME="480p"
480p/index.m3u8

#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,NAME="360p"
360p/index.m3u8
`)

	masterKey := fmt.Sprintf("media/%s/master.m3u8", jobID)
	if err := store.StreamUpload(ctx, cfg.MinioBucket, masterKey, bytes.NewBufferString(masterPlaylist), "application/vnd.apple.mpegurl"); err != nil {
		log.Printf("[Packager] Failed to upload master manifest for Job %s: %v", jobID, err)
		return
	}

	// Generate sub-variant fMP4 index.m3u8 playlists for each resolution tier
	dur := 60.0
	if job, _, err := repo.GetJobWithTasks(ctx, jobID); err == nil && job.DurationS != nil && *job.DurationS > 0 {
		dur = *job.DurationS
	}

	tiers := []string{"1080p", "720p", "480p", "360p"}
	for _, tier := range tiers {
		variantM3U8 := fmt.Sprintf(`#EXTM3U
#EXT-X-VERSION:7
#EXT-X-TARGETDURATION:%.0f
#EXT-X-MEDIA-SEQUENCE:0
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-MAP:URI="index.mp4"
#EXTINF:%.3f,
index.mp4
#EXT-X-ENDLIST
`, dur+1, dur)
		tierKey := fmt.Sprintf("media/%s/%s/index.m3u8", jobID, tier)
		_ = store.StreamUpload(ctx, cfg.MinioBucket, tierKey, bytes.NewBufferString(variantM3U8), "application/vnd.apple.mpegurl")
	}

	elapsedMs := time.Since(startTime).Milliseconds()
	log.Printf("[Packager] HLS Packaging complete for Job %s! Manifest: %s (%dms)", jobID, masterKey, elapsedMs)

	// Update task status in database
	if packagerTaskID != "" {
		_ = repo.CompleteTask(ctx, packagerTaskID, masterKey)
	}

	// Emit completion event for HLS packaging
	completedEvent := models.MediaTasksCompletedEvent{
		JobID:      jobID,
		TaskID:     packagerTaskID,
		TaskType:   models.TaskHLSPackage,
		OutputKey:  masterKey,
		DurationMs: elapsedMs,
		Timestamp:  time.Now().UTC(),
	}

	if producer != nil {
		_ = producer.PublishTaskCompleted(ctx, completedEvent)
	}
}
