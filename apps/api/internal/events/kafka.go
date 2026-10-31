package events

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

	"github.com/raghav/rendrift/apps/api/internal/models"
	kafka "github.com/segmentio/kafka-go"
)

// Kafka topics
const (
	TopicMediaJobsCreated    = "media.jobs.created"
	TopicMediaTasksQueued    = "media.tasks.queued"
	TopicMediaTasksProgress  = "media.tasks.progress"
	TopicMediaTasksCompleted = "media.tasks.completed"
	TopicMediaTasksFailed    = "media.tasks.failed"
)

// Producer defines the interface for publishing task and job events.
type Producer interface {
	PublishJobCreated(ctx context.Context, event models.MediaJobsCreatedEvent) error
	PublishTaskQueued(ctx context.Context, event models.MediaTasksQueuedEvent) error
	PublishTaskProgress(ctx context.Context, event models.MediaTasksProgressEvent) error
	PublishTaskCompleted(ctx context.Context, event models.MediaTasksCompletedEvent) error
	PublishTaskFailed(ctx context.Context, event models.MediaTasksFailedEvent) error
	Close() error
}

type kafkaProducer struct {
	writer *kafka.Writer
}

// NewKafkaProducer initializes a Kafka writer with connection pooling and batching.
func NewKafkaProducer(brokers string) Producer {
	brokerList := strings.Split(brokers, ",")
	for i, b := range brokerList {
		brokerList[i] = strings.TrimSpace(b)
	}

	w := &kafka.Writer{
		Addr:         kafka.TCP(brokerList...),
		Balancer:     &kafka.Hash{},
		BatchTimeout: 10 * time.Millisecond,
		RequiredAcks: kafka.RequireOne,
	}

	return &kafkaProducer{writer: w}
}

func (p *kafkaProducer) Close() error {
	if p.writer != nil {
		return p.writer.Close()
	}
	return nil
}

// PublishJobCreated publishes to media.jobs.created with key = jobId
func (p *kafkaProducer) PublishJobCreated(ctx context.Context, event models.MediaJobsCreatedEvent) error {
	bytes, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to serialize MediaJobsCreatedEvent: %w", err)
	}

	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicMediaJobsCreated,
		Key:   []byte(event.JobID),
		Value: bytes,
		Time:  event.Timestamp,
	})
}

// PublishTaskQueued publishes to media.tasks.queued with key = taskType
func (p *kafkaProducer) PublishTaskQueued(ctx context.Context, event models.MediaTasksQueuedEvent) error {
	bytes, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to serialize MediaTasksQueuedEvent: %w", err)
	}

	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicMediaTasksQueued,
		Key:   []byte(event.TaskType),
		Value: bytes,
		Time:  event.Timestamp,
	})
}

// PublishTaskProgress publishes to media.tasks.progress with key = jobId
func (p *kafkaProducer) PublishTaskProgress(ctx context.Context, event models.MediaTasksProgressEvent) error {
	bytes, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to serialize MediaTasksProgressEvent: %w", err)
	}

	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicMediaTasksProgress,
		Key:   []byte(event.JobID),
		Value: bytes,
		Time:  event.Timestamp,
	})
}

// PublishTaskCompleted publishes to media.tasks.completed with key = jobId
func (p *kafkaProducer) PublishTaskCompleted(ctx context.Context, event models.MediaTasksCompletedEvent) error {
	bytes, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to serialize MediaTasksCompletedEvent: %w", err)
	}

	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicMediaTasksCompleted,
		Key:   []byte(event.JobID),
		Value: bytes,
		Time:  event.Timestamp,
	})
}

// PublishTaskFailed publishes to media.tasks.failed with key = jobId
func (p *kafkaProducer) PublishTaskFailed(ctx context.Context, event models.MediaTasksFailedEvent) error {
	bytes, err := json.Marshal(event)
	if err != nil {
		return fmt.Errorf("failed to serialize MediaTasksFailedEvent: %w", err)
	}

	return p.writer.WriteMessages(ctx, kafka.Message{
		Topic: TopicMediaTasksFailed,
		Key:   []byte(event.JobID),
		Value: bytes,
		Time:  event.Timestamp,
	})
}
