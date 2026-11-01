-- Rendrift Database Initialization Schema
-- PostgreSQL 16+

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Jobs Table
CREATE TABLE IF NOT EXISTS jobs (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    workspace_id  UUID NOT NULL,
    status        TEXT NOT NULL DEFAULT 'pending',
    -- pending | planning | processing | completed | failed
    source_key    TEXT NOT NULL,          -- MinIO object key of raw upload
    output_prefix TEXT,                   -- MinIO prefix for all outputs
    duration_s    FLOAT,                  -- extracted via ffprobe
    source_codec  TEXT,
    source_res    TEXT,                   -- e.g. '1920x1080'
    priority      INT NOT NULL DEFAULT 5, -- 1 (high) to 10 (low)
    created_at    TIMESTAMPTZ DEFAULT now(),
    completed_at  TIMESTAMPTZ
);

-- Tasks Table (DAG nodes)
CREATE TABLE IF NOT EXISTS tasks (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    job_id       UUID NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
    type         TEXT NOT NULL,
    -- transcode_1080p | transcode_720p | transcode_480p | transcode_360p | thumbnail | hls_package
    status       TEXT NOT NULL DEFAULT 'pending',
    -- pending | queued | processing | completed | failed
    output_key   TEXT,          -- MinIO object key of this task's output
    progress     INT DEFAULT 0, -- 0–100, updated from FFmpeg stderr
    attempts     INT DEFAULT 0,
    error        TEXT,
    started_at   TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at   TIMESTAMPTZ DEFAULT now()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_tasks_job_id ON tasks(job_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_type ON tasks(type);
CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(status);
CREATE INDEX IF NOT EXISTS idx_jobs_workspace_id ON jobs(workspace_id);
CREATE INDEX IF NOT EXISTS idx_jobs_created_at ON jobs(created_at DESC);
