# Rendrift — Project Document

Oct 31, 2026 · @Raghav

## Overview

Rendrift is a distributed media processing pipeline — the infrastructure layer that sits behind any video platform. You upload a video, and Cineforge transcodes it into multiple resolutions, packages it as an HLS adaptive bitrate stream, extracts thumbnails, scores them with CV-based quality ranking, and delivers a structured S3-compatible output — all without the source file ever being fully buffered in memory.

The incumbents here are AWS MediaConvert, Mux, and Cloudinary. Rendrift is not a YouTube clone or a hosting app — it is the processing engine itself, built with Go microservices, Kafka, BullMQ, Redis, and FFmpeg, and observable end-to-end via a real-time Next.js dashboard.

**What makes it different from most portfolio projects:** every technology decision is load-bearing and explainable. FFmpeg is piped in streaming mode. Progress is derived from stderr parsing, not DB polling. The task model is a DAG, not a chain. The thumbnail scorer runs as an async Python sidecar — not in the critical transcoding path. An interviewer can ask "why" about any component and get a real systems answer.

## System Architecture

&#91;embedded content: Cineforge full pipeline · 8 services · Kafka backbone\]

The pipeline is split into clearly bounded services connected through Kafka. The Upload Service streams directly to MinIO and publishes a job event. The Job Planner reads video metadata with ffprobe and builds a task DAG — transcode tasks run in parallel via BullMQ, the HLS Packager only fires after all resolutions land. Redis carries live progress and SSE state; Postgres carries durable job and task records.

## Services Breakdown

| Service | Stack | Responsibility |
| --- | --- | --- |
| Upload Service | Go | Multipart HTTP endpoint; streams video directly to MinIO via piped io.Copy; writes job record to Postgres; publishes to media.jobs.created |
| Job Planner | Go | Consumes media.jobs.created; runs ffprobe to extract duration, codec, resolution; builds task DAG; publishes one task event per resolution + thumbnail to media.tasks.queued |
| Transcode Workers | Go + FFmpeg | Pulls tasks from BullMQ; streams source from MinIO into FFmpeg stdin; streams FFmpeg stdout back to MinIO; parses stderr for progress; publishes to media.tasks.progress every 2s |
| Thumbnail Worker | Python + OpenCV | Async sidecar; extracts one frame per N seconds; scores each on sharpness (Laplacian variance) and brightness; uploads all frames + best pick to MinIO |
| HLS Packager | Go | Fan-in step; fires after all transcode tasks complete; reads all resolution outputs from MinIO; generates master.m3u8, per-resolution playlists, and 6-second .ts segments |
| Progress Aggregator | Go | Consumes media.tasks.progress; aggregates per-task % into job-level %; writes to Redis; publishes to SSE channel for dashboard |
| Dashboard API | Go | REST + SSE; reads job/task state from Postgres; reads live progress from Redis; serves SSE stream per jobId |
| Dashboard UI | Next.js | Drag-and-drop upload; real-time per-task progress bars via SSE; HLS.js video player once job completes; thumbnail picker; job history and retry |
| Queue | BullMQ (Redis) | Priority job queue; short videos get higher priority; exponential backoff on failure; worker heartbeat for crash detection |
| Event Bus | Kafka | Durable task lifecycle events; progress stream; dead-letter topic for failed tasks with replay worker |

## Data Models

**jobs**

```sql
CREATE TABLE jobs (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id  UUID NOT NULL,
  status        TEXT NOT NULL DEFAULT 'pending',
  -- pending | planning | processing | completed | failed
  source_key    TEXT NOT NULL,          -- MinIO object key of raw upload
  output_prefix TEXT,                   -- MinIO prefix for all outputs
  duration_s    FLOAT,                  -- from ffprobe
  source_codec  TEXT,
  source_res    TEXT,                   -- e.g. '1920x1080'
  priority      INT NOT NULL DEFAULT 5, -- 1 (high) to 10 (low)
  created_at    TIMESTAMPTZ DEFAULT now(),
  completed_at  TIMESTAMPTZ
);
```

**tasks**

```sql
CREATE TABLE tasks (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  job_id      UUID NOT NULL REFERENCES jobs(id),
  type        TEXT NOT NULL,
  -- transcode_1080p | transcode_720p | transcode_480p | transcode_360p
  -- thumbnail | hls_package
  status      TEXT NOT NULL DEFAULT 'pending',
  -- pending | queued | processing | completed | failed
  output_key  TEXT,           -- MinIO object key of this task's output
  progress    INT DEFAULT 0,  -- 0–100, updated from FFmpeg stderr
  attempts    INT DEFAULT 0,
  error       TEXT,
  started_at  TIMESTAMPTZ,
  completed_at TIMESTAMPTZ
);
```

**Derived job status rule:** the API never stores job status redundantly. It derives it from task states at read time: all tasks completed → `completed`; any task `failed` after max attempts → `failed`; otherwise → `processing`. This keeps a single source of truth.

**Redis keys**

| Key pattern | Type | Value | TTL |
| --- | --- | --- | --- |
| `job:progress:{jobId}` | Hash | `{taskId: pct, ...}` | 1h |
| `worker:heartbeat:{workerId}` | String | timestamp | 30s |
| `incident:open:{jobId}` | String | `1` | until cleared |
| `sse:channel:{jobId}` | Pub/Sub | progress JSON | — |

## Kafka Topics & Event Contracts

| Topic | Producer | Consumer | Partition key | Retention |
| --- | --- | --- | --- | --- |
| `media.jobs.created` | Upload Service | Job Planner | `jobId` | 7 days |
| `media.tasks.queued` | Job Planner | Transcode Workers, Thumbnail Worker | `taskType` | 7 days |
| `media.tasks.progress` | Transcode Workers | Progress Aggregator | `jobId` | 1 day |
| `media.tasks.completed` | All workers | HLS Packager, Progress Aggregator | `jobId` | 7 days |
| `media.tasks.failed` | All workers | Dead-letter retry worker | `jobId` | 14 days |

**media.jobs.created**

```json
{
  "jobId": "uuid",
  "workspaceId": "uuid",
  "sourceKey": "uploads/raw/abc.mp4",
  "priority": 3,
  "ts": "2026-10-31T10:00:00Z"
}
```

**media.tasks.progress**

```json
{
  "jobId": "uuid",
  "taskId": "uuid",
  "taskType": "transcode_1080p",
  "pct": 47,
  "fps": 24,
  "ts": "2026-10-31T10:01:30Z"
}
```

**media.tasks.completed**

```json
{
  "jobId": "uuid",
  "taskId": "uuid",
  "taskType": "transcode_720p",
  "outputKey": "media/uuid/720p/index.m3u8",
  "durationMs": 42300,
  "ts": "2026-10-31T10:02:00Z"
}
```

**Why Kafka here but BullMQ for task execution:** Kafka gives durable, replayable event history and fan-out to multiple consumers (e.g., Progress Aggregator and HLS Packager both consume `media.tasks.completed`). BullMQ gives per-task priority, retry with exponential backoff, and worker concurrency control — things Kafka consumer groups don't do natively.

## Key Engineering Decisions

| Decision | Choice | Why |
| --- | --- | --- |
| Video I/O | Stream S3 → FFmpeg stdin → S3 (io.Copy pipe) | A 2GB file on 10 concurrent jobs = 20GB RAM if buffered. Pipe keeps memory flat at \~a few MB per worker. |
| Progress tracking | Parse FFmpeg stderr in a goroutine | FFmpeg writes frame/fps/time to stderr every second. Derive pct from time/duration. No DB polling needed. |
| Task model | DAG stored in Postgres, derived job status | Transcode tasks run in parallel. HLS Packager is a fan-in with an explicit dependency edge. No distributed locking needed. |
| AI enrichment (thumbnails) | Async Python sidecar, not in transcode path | If thumbnail scoring fails or is slow, it must not block video delivery. Runs independently on the same Kafka topic. |
| Queue | BullMQ over raw Kafka consumers | BullMQ gives priority (short clips jump the queue), per-job concurrency limits, and dead-letter with backoff. Kafka alone does not. |
| Worker crash recovery | Redis heartbeat TTL + task reset on startup | Workers write `SET worker:heartbeat:{id} EX 30` every 15s. On startup, a coordinator scans for in-progress tasks whose worker key expired and re-queues them. |
| HLS packaging | Separate service, fires on all-complete event | Packaging needs all resolutions to exist first — it is a fan-in, not a per-task step. Keeping it separate avoids coupling. |
| Storage | MinIO locally, swap for S3 in prod | Identical S3 API. No code changes needed to move to real S3. |
| Go for workers | Go over Node | FFmpeg piping, goroutines for concurrent stderr/stdout reads, and raw throughput. Node's single-threaded model fights the concurrency pattern here. |

## Implementation Roadmap

| Week | Focus | Milestone |
| --- | --- | --- |
| 1 | Foundation | MinIO + Kafka + Postgres running in Docker Compose. Upload Service streams a video to MinIO. Job record created. |
| 2 | Single transcode | One Go worker, one resolution (720p). FFmpeg piped — source from MinIO, output back. Prove the streaming pipeline end to end. |
| 3 | Job Planner + Task DAG | ffprobe metadata extraction. Task DAG written to Postgres. Planner publishes 4 transcode tasks + 1 thumbnail task to BullMQ. Workers pick them up in parallel. |
| 4 | Progress tracking | FFmpeg stderr parsing goroutine. Progress events → Kafka → Progress Aggregator → Redis. SSE endpoint. Dashboard shows live per-task % bars. |
| 5 | Thumbnail Worker | Python + OpenCV service. Frame extraction at 1 fps. Laplacian variance scoring. Best-frame selection. Upload to MinIO with structured path. |
| 6 | HLS Packager | master.m3u8 + per-resolution playlists + 6s .ts segments. HLS.js integrated into Next.js dashboard. First end-to-end playback. |
| 7 | Failure handling + polish | Worker crash recovery (heartbeat TTL). Dead-letter topic + retry worker. Retry UI in dashboard. Worker fleet status panel. Docker Compose cleaned up with proper env config and health checks. |

**Start here on day one:**

```bash
docker compose up kafka zookeeper minio postgres redis
```

Get a video into MinIO with a Go HTTP handler using `io.Copy`. Don't touch FFmpeg until the upload pipeline is solid.

## Initial AI Prompt

Paste this as the first message when starting Cineforge with any AI coding assistant.

---

```
You are helping me build Rendrift — a distributed media processing pipeline.

## What it is
Rendrift transcodes uploaded videos into multiple resolutions (1080p, 720p, 480p, 360p),
packages them as HLS adaptive bitrate streams, extracts and scores thumbnails, and delivers
everything to MinIO (S3-compatible storage). It is NOT a video hosting app — it is the
processing infrastructure itself.

## Tech stack
- Upload Service: Go (net/http, aws-sdk-go-v2 for MinIO)
- Job Planner: Go (ffprobe via os/exec, sarama for Kafka)
- Transcode Workers: Go + FFmpeg (piped via os/exec stdin/stdout, sarama, BullMQ via go-redis)
- Thumbnail Worker: Python (opencv-python, boto3 for MinIO, kafka-python)
- HLS Packager: Go (ffmpeg -hls_time 6, aws-sdk-go-v2)
- Progress Aggregator: Go (sarama consumer, go-redis, SSE)
- Dashboard: Next.js 14 App Router, TypeScript, Tailwind, HLS.js
- Queue: BullMQ backed by Redis
- Event bus: Kafka (5 topics — see below)
- Storage: MinIO (local S3)
- DB: Postgres 16
- Infra: Docker Compose

## Kafka topics
- media.jobs.created (producer: Upload Service, consumer: Job Planner)
- media.tasks.queued (producer: Job Planner, consumer: Transcode/Thumbnail workers via BullMQ)
- media.tasks.progress (producer: Transcode Workers, consumer: Progress Aggregator)
- media.tasks.completed (producer: all workers, consumer: HLS Packager + Progress Aggregator)
- media.tasks.failed (producer: all workers, consumer: dead-letter retry worker)

## Core rules you must follow
1. The video file must NEVER be fully buffered in memory. Stream MinIO → FFmpeg stdin,
   FFmpeg stdout → MinIO using io.Copy pipes with proper backpressure.
2. FFmpeg progress is parsed from stderr (frame= fps= time= lines). Parse in a separate
   goroutine, compute pct = parsed_time / total_duration, publish to Kafka every 2s.
3. Tasks are a DAG, not a chain. Transcode tasks (4 resolutions) run in parallel via BullMQ.
   HLS Packager only fires after ALL transcode tasks emit media.tasks.completed.
4. Job status is DERIVED from task states at read time — never stored redundantly.
   All tasks completed → job completed. Any task failed (after retries) → job failed.
5. The Thumbnail Worker is an async sidecar. It must not block or slow down the transcode path.
6. Worker crash recovery: workers write Redis key `worker:heartbeat:{id}` with EX 30 every 15s.
   On startup, scan for in-progress tasks whose worker key has expired and re-queue them.
7. Use MinIO locally with aws-sdk-go-v2. The code must work with real AWS S3 by changing
   only the endpoint config — no code changes elsewhere.

## MinIO output structure
/media/{jobId}/master.m3u8
/media/{jobId}/1080p/index.m3u8
/media/{jobId}/1080p/seg001.ts ...
/media/{jobId}/720p/index.m3u8
/media/{jobId}/720p/seg001.ts ...
/media/{jobId}/thumb/0001.jpg
/media/{jobId}/thumb/best.jpg

## Postgres schema (already created)
jobs: id, workspace_id, status, source_key, output_prefix, duration_s,
      source_codec, source_res, priority, created_at, completed_at
tasks: id, job_id, type, status, output_key, progress, attempts, error,
       started_at, completed_at

## What I want you to build first
[REPLACE THIS LINE with your current task, e.g.:
"Build the Upload Service in Go. Multipart endpoint POST /upload.
 Stream the file directly to MinIO using io.Copy. Write the job record to Postgres.
 Publish to media.jobs.created on Kafka. Return the jobId immediately."]
```
