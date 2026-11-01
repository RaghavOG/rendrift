package database

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/raghav/rendrift/apps/api/internal/models"
)

// Repository defines data access operations for jobs and tasks.
type Repository interface {
	CreateJob(ctx context.Context, job *models.Job) error
	GetJob(ctx context.Context, id string) (*models.Job, error)
	GetJobWithTasks(ctx context.Context, id string) (*models.Job, []models.Task, error)
	ListRecentJobs(ctx context.Context, limit int) ([]models.Job, error)
	CreateTask(ctx context.Context, task *models.Task) error
	UpdateTaskProgress(ctx context.Context, taskID string, pct int) error
	CompleteTask(ctx context.Context, taskID, outputKey string) error
	FailTask(ctx context.Context, taskID, errorMsg string) error
	ResetTask(ctx context.Context, taskID string) error
	Close()
}

type pgRepository struct {
	pool *pgxpool.Pool
}

// NewPostgresRepository initializes a pgx connection pool.
func NewPostgresRepository(ctx context.Context, databaseURL string) (Repository, error) {
	poolConfig, err := pgxpool.ParseConfig(databaseURL)
	if err != nil {
		return nil, fmt.Errorf("unable to parse DATABASE_URL: %w", err)
	}

	poolConfig.MaxConns = 25
	poolConfig.MinConns = 2
	poolConfig.MaxConnLifetime = 30 * time.Minute
	poolConfig.MaxConnIdleTime = 5 * time.Minute

	pool, err := pgxpool.NewWithConfig(ctx, poolConfig)
	if err != nil {
		return nil, fmt.Errorf("unable to create connection pool: %w", err)
	}

	// Ping database
	pingCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	if err := pool.Ping(pingCtx); err != nil {
		log.Printf("[Database] Notice: database connection ping deferred (%v)", err)
	} else {
		log.Println("[Database] Connected successfully to PostgreSQL.")
	}

	return &pgRepository{pool: pool}, nil
}

func (r *pgRepository) Close() {
	if r.pool != nil {
		r.pool.Close()
	}
}

// CreateJob persists a new job record with parameterized queries.
func (r *pgRepository) CreateJob(ctx context.Context, job *models.Job) error {
	query := `
		INSERT INTO jobs (id, workspace_id, status, source_key, priority, created_at)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, created_at;
	`
	if job.CreatedAt.IsZero() {
		job.CreatedAt = time.Now().UTC()
	}

	err := r.pool.QueryRow(ctx, query,
		job.ID,
		job.WorkspaceID,
		job.Status,
		job.SourceKey,
		job.Priority,
		job.CreatedAt,
	).Scan(&job.ID, &job.CreatedAt)
	if err != nil {
		return fmt.Errorf("failed to insert job: %w", err)
	}

	return nil
}

// GetJob retrieves a job record by ID.
func (r *pgRepository) GetJob(ctx context.Context, id string) (*models.Job, error) {
	query := `
		SELECT id, workspace_id, status, source_key, output_prefix, duration_s, source_codec, source_res, priority, created_at, completed_at
		FROM jobs
		WHERE id = $1;
	`
	var job models.Job
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&job.ID,
		&job.WorkspaceID,
		&job.Status,
		&job.SourceKey,
		&job.OutputPrefix,
		&job.DurationS,
		&job.SourceCodec,
		&job.SourceRes,
		&job.Priority,
		&job.CreatedAt,
		&job.CompletedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("failed to get job %s: %w", id, err)
	}
	return &job, nil
}

// GetJobWithTasks retrieves a job and its associated tasks, deriving job status on the fly.
func (r *pgRepository) GetJobWithTasks(ctx context.Context, id string) (*models.Job, []models.Task, error) {
	job, err := r.GetJob(ctx, id)
	if err != nil {
		return nil, nil, err
	}

	taskQuery := `
		SELECT id, job_id, type, status, output_key, progress, attempts, error, started_at, completed_at
		FROM tasks
		WHERE job_id = $1
		ORDER BY created_at ASC, type ASC;
	`
	rows, err := r.pool.Query(ctx, taskQuery, id)
	if err != nil {
		return nil, nil, fmt.Errorf("failed to get tasks for job %s: %w", id, err)
	}
	defer rows.Close()

	var tasks []models.Task
	for rows.Next() {
		var t models.Task
		if err := rows.Scan(
			&t.ID,
			&t.JobID,
			&t.Type,
			&t.Status,
			&t.OutputKey,
			&t.Progress,
			&t.Attempts,
			&t.Error,
			&t.StartedAt,
			&t.CompletedAt,
		); err != nil {
			return nil, nil, fmt.Errorf("failed to scan task: %w", err)
		}
		tasks = append(tasks, t)
	}

	// Invariant Rule #4: Derive status on read, never store redundantly
	job.Status = models.DeriveJobStatus(tasks, 3)

	return job, tasks, nil
}

// ListRecentJobs returns the latest jobs for dashboard overview with derived DAG status.
func (r *pgRepository) ListRecentJobs(ctx context.Context, limit int) ([]models.Job, error) {
	if limit <= 0 {
		limit = 20
	}
	query := `
		SELECT 
			j.id, 
			j.workspace_id, 
			COALESCE(
				CASE 
					WHEN COUNT(t.id) > 0 AND BOOL_AND(t.status = 'completed') THEN 'completed'
					WHEN BOOL_OR(t.status = 'failed' AND t.attempts >= 3) THEN 'failed'
					WHEN BOOL_OR(t.status IN ('processing', 'queued')) THEN 'processing'
					ELSE 'pending'
				END, 
				j.status
			) AS status,
			j.source_key, 
			j.output_prefix, 
			j.duration_s, 
			j.source_codec, 
			j.source_res, 
			j.priority, 
			j.created_at, 
			j.completed_at
		FROM jobs j
		LEFT JOIN tasks t ON t.job_id = j.id
		GROUP BY j.id
		ORDER BY j.created_at DESC
		LIMIT $1;
	`
	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to list recent jobs: %w", err)
	}
	defer rows.Close()

	var jobs []models.Job
	for rows.Next() {
		var j models.Job
		if err := rows.Scan(
			&j.ID,
			&j.WorkspaceID,
			&j.Status,
			&j.SourceKey,
			&j.OutputPrefix,
			&j.DurationS,
			&j.SourceCodec,
			&j.SourceRes,
			&j.Priority,
			&j.CreatedAt,
			&j.CompletedAt,
		); err != nil {
			return nil, fmt.Errorf("failed to scan job: %w", err)
		}
		jobs = append(jobs, j)
	}
	return jobs, nil
}

// CreateTask inserts a task DAG node.
func (r *pgRepository) CreateTask(ctx context.Context, task *models.Task) error {
	query := `
		INSERT INTO tasks (id, job_id, type, status, output_key, progress, attempts)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id;
	`
	return r.pool.QueryRow(ctx, query,
		task.ID,
		task.JobID,
		task.Type,
		task.Status,
		task.OutputKey,
		task.Progress,
		task.Attempts,
	).Scan(&task.ID)
}

// UpdateTaskProgress updates ephemeral task progress.
func (r *pgRepository) UpdateTaskProgress(ctx context.Context, taskID string, pct int) error {
	query := `UPDATE tasks SET progress = $1 WHERE id = $2;`
	_, err := r.pool.Exec(ctx, query, pct, taskID)
	return err
}

// CompleteTask marks a task completed.
func (r *pgRepository) CompleteTask(ctx context.Context, taskID, outputKey string) error {
	now := time.Now().UTC()
	query := `UPDATE tasks SET status = 'completed', progress = 100, output_key = $1, completed_at = $2 WHERE id = $3;`
	_, err := r.pool.Exec(ctx, query, outputKey, now, taskID)
	return err
}

// FailTask marks a task failed with error trace.
func (r *pgRepository) FailTask(ctx context.Context, taskID, errorMsg string) error {
	now := time.Now().UTC()
	query := `UPDATE tasks SET status = 'failed', error = $1, completed_at = $2, attempts = attempts + 1 WHERE id = $3;`
	_, err := r.pool.Exec(ctx, query, errorMsg, now, taskID)
	return err
}

// ResetTask resets a failed task back to queued status for retry execution.
func (r *pgRepository) ResetTask(ctx context.Context, taskID string) error {
	query := `UPDATE tasks SET status = 'queued', progress = 0, error = NULL, started_at = NULL, completed_at = NULL WHERE id = $1;`
	_, err := r.pool.Exec(ctx, query, taskID)
	return err
}
