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
	ListPublicVideos(ctx context.Context, limit int) ([]models.PublicVideo, error)
	GetPublicVideo(ctx context.Context, id string) (*models.PublicVideo, error)
	IncrementVideoViews(ctx context.Context, id string) error

	CreateUser(ctx context.Context, user *models.User) error
	GetUserByEmail(ctx context.Context, email string) (*models.User, error)
	GetUserByID(ctx context.Context, id string) (*models.User, error)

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
		INSERT INTO jobs (id, workspace_id, user_id, title, is_public, status, source_key, priority, created_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
		RETURNING id, created_at;
	`
	if job.CreatedAt.IsZero() {
		job.CreatedAt = time.Now().UTC()
	}
	if job.Title == "" {
		job.Title = "Untitled Video"
	}

	err := r.pool.QueryRow(ctx, query,
		job.ID,
		job.WorkspaceID,
		job.UserID,
		job.Title,
		job.IsPublic,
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
		SELECT 
			j.id, j.workspace_id, j.user_id, j.title, j.is_public, j.views, j.thumbnail_url,
			j.status, j.source_key, j.output_prefix, j.duration_s, j.source_codec, j.source_res, j.priority, j.created_at, j.completed_at,
			COALESCE(u.name, 'Alex Rivers') as author_name,
			COALESCE(u.avatar_url, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80') as author_avatar
		FROM jobs j
		LEFT JOIN users u ON u.id = j.user_id
		WHERE j.id = $1;
	`
	var job models.Job
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&job.ID,
		&job.WorkspaceID,
		&job.UserID,
		&job.Title,
		&job.IsPublic,
		&job.Views,
		&job.ThumbnailURL,
		&job.Status,
		&job.SourceKey,
		&job.OutputPrefix,
		&job.DurationS,
		&job.SourceCodec,
		&job.SourceRes,
		&job.Priority,
		&job.CreatedAt,
		&job.CompletedAt,
		&job.AuthorName,
		&job.AuthorAvatar,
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
			j.user_id,
			COALESCE(j.title, 'Untitled Video') AS title,
			j.is_public,
			j.views,
			j.thumbnail_url,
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
			j.completed_at,
			COALESCE(u.name, 'Alex Rivers') AS author_name,
			COALESCE(u.avatar_url, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80') AS author_avatar
		FROM jobs j
		LEFT JOIN tasks t ON t.job_id = j.id
		LEFT JOIN users u ON u.id = j.user_id
		GROUP BY j.id, u.name, u.avatar_url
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
			&j.UserID,
			&j.Title,
			&j.IsPublic,
			&j.Views,
			&j.ThumbnailURL,
			&j.Status,
			&j.SourceKey,
			&j.OutputPrefix,
			&j.DurationS,
			&j.SourceCodec,
			&j.SourceRes,
			&j.Priority,
			&j.CreatedAt,
			&j.CompletedAt,
			&j.AuthorName,
			&j.AuthorAvatar,
		); err != nil {
			return nil, fmt.Errorf("failed to scan job: %w", err)
		}
		jobs = append(jobs, j)
	}
	return jobs, nil
}

// ListPublicVideos returns all completed public videos for the SaaS showcase feed.
func (r *pgRepository) ListPublicVideos(ctx context.Context, limit int) ([]models.PublicVideo, error) {
	if limit <= 0 {
		limit = 50
	}
	query := `
		SELECT 
			j.id, 
			COALESCE(j.title, 'Untitled Video') AS title,
			COALESCE(j.duration_s, 0) AS duration_s,
			COALESCE(j.source_res, '1080p') AS source_res,
			COALESCE(j.source_codec, 'H.264') AS source_codec,
			j.views,
			COALESCE(j.thumbnail_url, '') AS thumbnail_url,
			j.created_at,
			COALESCE(u.name, 'Alex Rivers') AS author_name,
			COALESCE(u.avatar_url, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80') AS author_avatar
		FROM jobs j
		LEFT JOIN users u ON u.id = j.user_id
		WHERE j.is_public = TRUE
		ORDER BY j.created_at DESC
		LIMIT $1;
	`
	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, fmt.Errorf("failed to query public videos: %w", err)
	}
	defer rows.Close()

	var videos []models.PublicVideo
	for rows.Next() {
		var v models.PublicVideo
		if err := rows.Scan(
			&v.ID,
			&v.Title,
			&v.DurationS,
			&v.Resolution,
			&v.Codec,
			&v.Views,
			&v.ThumbnailURL,
			&v.CreatedAt,
			&v.AuthorName,
			&v.AuthorAvatar,
		); err != nil {
			return nil, fmt.Errorf("failed to scan public video: %w", err)
		}
		if v.ThumbnailURL == "" {
			v.ThumbnailURL = fmt.Sprintf("/api/v1/stream/%s/thumb/best.jpg", v.ID)
		}
		v.HLSURL = fmt.Sprintf("/api/v1/stream/%s/master.m3u8", v.ID)
		v.DirectMP4URL = fmt.Sprintf("/api/v1/stream/%s/1080p/index.mp4", v.ID)
		videos = append(videos, v)
	}
	return videos, nil
}

// GetPublicVideo retrieves a single public video by job ID.
func (r *pgRepository) GetPublicVideo(ctx context.Context, id string) (*models.PublicVideo, error) {
	query := `
		SELECT 
			j.id, 
			COALESCE(j.title, 'Untitled Video') AS title,
			COALESCE(j.duration_s, 0) AS duration_s,
			COALESCE(j.source_res, '1080p') AS source_res,
			COALESCE(j.source_codec, 'H.264') AS source_codec,
			j.views,
			COALESCE(j.thumbnail_url, '') AS thumbnail_url,
			j.created_at,
			COALESCE(u.name, 'Alex Rivers') AS author_name,
			COALESCE(u.avatar_url, 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80') AS author_avatar
		FROM jobs j
		LEFT JOIN users u ON u.id = j.user_id
		WHERE j.id = $1;
	`
	var v models.PublicVideo
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&v.ID,
		&v.Title,
		&v.DurationS,
		&v.Resolution,
		&v.Codec,
		&v.Views,
		&v.ThumbnailURL,
		&v.CreatedAt,
		&v.AuthorName,
		&v.AuthorAvatar,
	)
	if err != nil {
		return nil, fmt.Errorf("public video not found: %w", err)
	}
	if v.ThumbnailURL == "" {
		v.ThumbnailURL = fmt.Sprintf("/api/v1/stream/%s/thumb/best.jpg", v.ID)
	}
	v.HLSURL = fmt.Sprintf("/api/v1/stream/%s/master.m3u8", v.ID)
	v.DirectMP4URL = fmt.Sprintf("/api/v1/stream/%s/1080p/index.mp4", v.ID)
	return &v, nil
}

// IncrementVideoViews safely increments the view counter for a video.
func (r *pgRepository) IncrementVideoViews(ctx context.Context, id string) error {
	query := `UPDATE jobs SET views = views + 1 WHERE id = $1;`
	_, err := r.pool.Exec(ctx, query, id)
	return err
}

// CreateUser registers a new SaaS user in the database.
func (r *pgRepository) CreateUser(ctx context.Context, user *models.User) error {
	query := `
		INSERT INTO users (id, email, password_hash, name, avatar_url, role, created_at, updated_at)
		VALUES ($1, LOWER($2), $3, $4, $5, $6, $7, $8)
		RETURNING id, created_at, updated_at;
	`
	now := time.Now().UTC()
	if user.CreatedAt.IsZero() {
		user.CreatedAt = now
	}
	if user.UpdatedAt.IsZero() {
		user.UpdatedAt = now
	}
	if user.Role == "" {
		user.Role = "creator"
	}
	return r.pool.QueryRow(ctx, query,
		user.ID,
		user.Email,
		user.PasswordHash,
		user.Name,
		user.AvatarURL,
		user.Role,
		user.CreatedAt,
		user.UpdatedAt,
	).Scan(&user.ID, &user.CreatedAt, &user.UpdatedAt)
}

// GetUserByEmail finds a user by email address.
func (r *pgRepository) GetUserByEmail(ctx context.Context, email string) (*models.User, error) {
	query := `
		SELECT id, email, password_hash, name, avatar_url, role, created_at, updated_at
		FROM users
		WHERE email = LOWER($1);
	`
	var u models.User
	var avatarURL *string
	err := r.pool.QueryRow(ctx, query, email).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.Name,
		&avatarURL,
		&u.Role,
		&u.CreatedAt,
		&u.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("user not found with email %s: %w", email, err)
	}
	if avatarURL != nil {
		u.AvatarURL = *avatarURL
	}
	return &u, nil
}

// GetUserByID finds a user by ID.
func (r *pgRepository) GetUserByID(ctx context.Context, id string) (*models.User, error) {
	query := `
		SELECT id, email, password_hash, name, avatar_url, role, created_at, updated_at
		FROM users
		WHERE id = $1;
	`
	var u models.User
	var avatarURL *string
	err := r.pool.QueryRow(ctx, query, id).Scan(
		&u.ID,
		&u.Email,
		&u.PasswordHash,
		&u.Name,
		&avatarURL,
		&u.Role,
		&u.CreatedAt,
		&u.UpdatedAt,
	)
	if err != nil {
		return nil, fmt.Errorf("user not found with id %s: %w", id, err)
	}
	if avatarURL != nil {
		u.AvatarURL = *avatarURL
	}
	return &u, nil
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
