package models

import "time"

// Task types
const (
	TaskTranscode1080p = "transcode_1080p"
	TaskTranscode720p  = "transcode_720p"
	TaskTranscode480p  = "transcode_480p"
	TaskTranscode360p  = "transcode_360p"
	TaskThumbnail      = "thumbnail"
	TaskHLSPackage     = "hls_package"
)

// Status states
const (
	StatusPending    = "pending"
	StatusPlanning   = "planning"
	StatusQueued     = "queued"
	StatusProcessing = "processing"
	StatusCompleted  = "completed"
	StatusFailed     = "failed"
)

// User represents an authenticated SaaS account.
type User struct {
	ID           string    `json:"id" db:"id"`
	Email        string    `json:"email" db:"email"`
	PasswordHash string    `json:"-" db:"password_hash"`
	Name         string    `json:"name" db:"name"`
	AvatarURL    string    `json:"avatarUrl,omitempty" db:"avatar_url"`
	Role         string    `json:"role" db:"role"`
	CreatedAt    time.Time `json:"createdAt" db:"created_at"`
	UpdatedAt    time.Time `json:"updatedAt" db:"updated_at"`
}

// Job represents a video processing job in PostgreSQL.
type Job struct {
	ID           string     `json:"id" db:"id"`
	WorkspaceID  string     `json:"workspaceId" db:"workspace_id"`
	UserID       *string    `json:"userId,omitempty" db:"user_id"`
	Title        string     `json:"title" db:"title"`
	IsPublic     bool       `json:"isPublic" db:"is_public"`
	Views        int        `json:"views" db:"views"`
	ThumbnailURL *string    `json:"thumbnailUrl,omitempty" db:"thumbnail_url"`
	Status       string     `json:"status" db:"status"`
	SourceKey    string     `json:"sourceKey" db:"source_key"`
	OutputPrefix *string    `json:"outputPrefix,omitempty" db:"output_prefix"`
	DurationS    *float64   `json:"durationS,omitempty" db:"duration_s"`
	SourceCodec  *string    `json:"sourceCodec,omitempty" db:"source_codec"`
	SourceRes    *string    `json:"sourceRes,omitempty" db:"source_res"`
	Priority     int        `json:"priority" db:"priority"`
	CreatedAt    time.Time  `json:"createdAt" db:"created_at"`
	CompletedAt  *time.Time `json:"completedAt,omitempty" db:"completed_at"`
	AuthorName   string     `json:"authorName,omitempty"`
	AuthorAvatar string     `json:"authorAvatar,omitempty"`
}

// PublicVideo represents an item in the public showcase feed with full playback URLs.
type PublicVideo struct {
	ID           string    `json:"id"`
	Title        string    `json:"title"`
	DurationS    float64   `json:"durationS"`
	Resolution   string    `json:"resolution"`
	Codec        string    `json:"codec"`
	Views        int       `json:"views"`
	ThumbnailURL string    `json:"thumbnailUrl"`
	HLSURL       string    `json:"hlsUrl"`
	DirectMP4URL string    `json:"directMp4Url"`
	CreatedAt    time.Time `json:"createdAt"`
	AuthorName   string    `json:"authorName"`
	AuthorAvatar string    `json:"authorAvatar"`
}

// Task represents an individual execution unit in the DAG.
type Task struct {
	ID          string     `json:"id" db:"id"`
	JobID       string     `json:"jobId" db:"job_id"`
	Type        string     `json:"type" db:"type"`
	Status      string     `json:"status" db:"status"`
	OutputKey   *string    `json:"outputKey,omitempty" db:"output_key"`
	Progress    int        `json:"progress" db:"progress"`
	Attempts    int        `json:"attempts" db:"attempts"`
	Error       *string    `json:"error,omitempty" db:"error"`
	StartedAt   *time.Time `json:"startedAt,omitempty" db:"started_at"`
	CompletedAt *time.Time `json:"completedAt,omitempty" db:"completed_at"`
}

// MediaJobsCreatedEvent payload for Kafka topic media.jobs.created
type MediaJobsCreatedEvent struct {
	JobID       string    `json:"jobId"`
	WorkspaceID string    `json:"workspaceId"`
	SourceKey   string    `json:"sourceKey"`
	Priority    int       `json:"priority"`
	Timestamp   time.Time `json:"ts"`
}

// MediaTasksQueuedEvent payload for Kafka topic media.tasks.queued
type MediaTasksQueuedEvent struct {
	JobID     string    `json:"jobId"`
	TaskID    string    `json:"taskId"`
	TaskType  string    `json:"taskType"`
	SourceKey string    `json:"sourceKey"`
	OutputKey string    `json:"outputKey"`
	DurationS float64   `json:"durationS"`
	Priority  int       `json:"priority"`
	Timestamp time.Time `json:"ts"`
}

// MediaTasksProgressEvent payload for Kafka topic media.tasks.progress
type MediaTasksProgressEvent struct {
	JobID     string    `json:"jobId"`
	TaskID    string    `json:"taskId"`
	TaskType  string    `json:"taskType"`
	Pct       int       `json:"pct"`
	FPS       float64   `json:"fps"`
	TimeSec   float64   `json:"timeSec,omitempty"`
	Timestamp time.Time `json:"ts"`
}

// MediaTasksCompletedEvent payload for Kafka topic media.tasks.completed
type MediaTasksCompletedEvent struct {
	JobID      string    `json:"jobId"`
	TaskID     string    `json:"taskId"`
	TaskType   string    `json:"taskType"`
	OutputKey  string    `json:"outputKey"`
	DurationMs int64     `json:"durationMs"`
	Timestamp  time.Time `json:"ts"`
}

// MediaTasksFailedEvent payload for Kafka topic media.tasks.failed
type MediaTasksFailedEvent struct {
	JobID     string    `json:"jobId"`
	TaskID    string    `json:"taskId"`
	TaskType  string    `json:"taskType"`
	Error     string    `json:"error"`
	Attempts  int       `json:"attempts"`
	Retryable bool      `json:"retryable"`
	Timestamp time.Time `json:"ts"`
}

// DeriveJobStatus calculates top-level job state from its tasks without redundant DB writes.
func DeriveJobStatus(tasks []Task, maxAttempts int) string {
	if len(tasks) == 0 {
		return StatusPending
	}

	allCompleted := true
	hasFailed := false

	for _, t := range tasks {
		if t.Status == StatusFailed && t.Attempts >= maxAttempts {
			hasFailed = true
		}
		if t.Status != StatusCompleted {
			allCompleted = false
		}
	}

	if hasFailed {
		return StatusFailed
	}
	if allCompleted {
		return StatusCompleted
	}
	return StatusProcessing
}
