package events

import (
	"context"

	"github.com/raghav/rendrift/apps/api/internal/models"
)

// Kafka topics
const (
	TopicMediaJobsCreated   = "media.jobs.created"
	TopicMediaTasksQueued   = "media.tasks.queued"
	TopicMediaTasksProgress = "media.tasks.progress"
	TopicMediaTasksCompleted= "media.tasks.completed"
	TopicMediaTasksFailed   = "media.tasks.failed"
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

// ConsumerHandler is a callback function invoked when an event arrives from Kafka.
type ConsumerHandler func(ctx context.Context, topic string, partition int32, offset int64, key, value []byte) error
