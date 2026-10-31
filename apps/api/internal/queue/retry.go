package queue

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math"
	"time"

	"github.com/raghav/rendrift/apps/api/internal/database"
	"github.com/raghav/rendrift/apps/api/internal/events"
	"github.com/raghav/rendrift/apps/api/internal/models"
	kafka "github.com/segmentio/kafka-go"
)

const (
	MaxRetryAttempts = 3
	BaseBackoffSec   = 2.0
)

// RetryWorker consumes failed tasks and coordinates exponential backoff retries.
type RetryWorker struct {
	repo     database.Repository
	producer events.Producer
	brokers  string
}

// NewRetryWorker creates a DLQ retry processor.
func NewRetryWorker(repo database.Repository, producer events.Producer, brokers string) *RetryWorker {
	return &RetryWorker{
		repo:     repo,
		producer: producer,
		brokers:  brokers,
	}
}

// Start begins consuming from media.tasks.failed
func (r *RetryWorker) Start(ctx context.Context) {
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:  []string{r.brokers},
		Topic:    events.TopicMediaTasksFailed,
		GroupID:  "rendrift-dlq-retriers",
		MinBytes: 1e3,
		MaxBytes: 10e6,
	})
	defer reader.Close()

	log.Printf("[DLQ] Listening for failed tasks on %s...", events.TopicMediaTasksFailed)

	for {
		msg, err := reader.ReadMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			log.Printf("[DLQ] Error reading message: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var failedEvent models.MediaTasksFailedEvent
		if err := json.Unmarshal(msg.Value, &failedEvent); err != nil {
			log.Printf("[DLQ] Invalid JSON payload: %v", err)
			continue
		}

		go r.handleFailedTask(ctx, failedEvent)
	}
}

func (r *RetryWorker) handleFailedTask(ctx context.Context, failed models.MediaTasksFailedEvent) {
	log.Printf("[DLQ] Task %s for Job %s failed (Attempt %d/%d). Error: %s",
		failed.TaskID, failed.JobID, failed.Attempts, MaxRetryAttempts, failed.Error)

	if !failed.Retryable || failed.Attempts >= MaxRetryAttempts {
		log.Printf("[DLQ] Max retry attempts exhausted for task %s (%s). Permanently marked as failed.",
			failed.TaskID, failed.TaskType)
		if r.repo != nil {
			_ = r.repo.FailTask(ctx, failed.TaskID, fmt.Sprintf("Exhausted %d retry attempts: %s", failed.Attempts, failed.Error))
		}
		return
	}

	// Calculate exponential backoff: delay = BaseBackoffSec * 2^(attempts-1)
	backoffSec := BaseBackoffSec * math.Pow(2, float64(failed.Attempts-1))
	log.Printf("[DLQ] Scheduling retry #%d for task %s after %.1f seconds...",
		failed.Attempts+1, failed.TaskID, backoffSec)

	time.Sleep(time.Duration(backoffSec * float64(time.Second)))

	// Re-queue the task
	requeuedEvent := models.MediaTasksQueuedEvent{
		JobID:     failed.JobID,
		TaskID:    failed.TaskID,
		TaskType:  failed.TaskType,
		Priority:  3, // Boost priority on retry
		Timestamp: time.Now().UTC(),
	}

	if r.producer != nil {
		if err := r.producer.PublishTaskQueued(ctx, requeuedEvent); err != nil {
			log.Printf("[DLQ] Failed to republish task %s: %v", failed.TaskID, err)
			return
		}
	}

	if r.repo != nil {
		_ = r.repo.UpdateTaskProgress(ctx, failed.TaskID, 0)
	}

	log.Printf("[DLQ] Task %s (%s) re-queued successfully for execution.", failed.TaskID, failed.TaskType)
}
