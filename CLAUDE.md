# Rendrift — Assistant & Developer Guide (CLAUDE.md)

This file defines the engineering constraints, architectural principles, directory conventions, and operational workflows for **Rendrift**. Any AI agent or developer contributing to this repository must adhere to these directives.

---

## 1. Core Architectural Non-Negotiables

1. **Zero In-Memory Video Buffering:**
   - Raw video files must **never** be loaded entirely into RAM.
   - Use `io.Copy` and Unix pipes: `MinIO GetObject -> FFmpeg stdin -> FFmpeg stdout -> MinIO PutObject`.
   - Worker memory usage must remain flat (~few MBs) even when processing multi-gigabyte videos.

2. **No DB Polling for Progress:**
   - FFmpeg progress is derived exclusively by parsing `stderr` (`frame=`, `fps=`, `time=`) in a dedicated goroutine.
   - Compute `pct = parsed_time / total_duration` and emit to Kafka `media.tasks.progress` every 2 seconds.
   - Redis holds ephemeral progress state (`job:progress:{jobId}`); PostgreSQL stores only durable status transitions (`pending`, `completed`, `failed`).

3. **Task DAG Model & Derived Job Status:**
   - A job consists of a DAG of tasks (`transcode_1080p`, `transcode_720p`, `transcode_480p`, `transcode_360p`, `thumbnail`, `hls_package`).
   - Job status is **derived on query** from the subtasks in the `tasks` table. It must never be stored redundantly in the database to prevent race conditions and eliminate distributed locking.

4. **Async Python CV Sidecar for Thumbnails:**
   - The thumbnail worker runs independently using Python + OpenCV (Laplacian variance for sharpness scoring).
   - It consumes from Kafka and uploads to MinIO. It must **never** block, delay, or sit in the critical path of video transcoding.

5. **Dual Messaging Topology:**
   - **BullMQ (Redis):** Task execution, concurrency control, job priority (short videos jump the queue), worker heartbeats, and exponential backoff retries.
   - **Kafka:** Immutable event audit log, replayability, and multi-consumer fan-out (`media.jobs.created`, `media.tasks.queued`, `media.tasks.progress`, `media.tasks.completed`, `media.tasks.failed`).

6. **Worker Crash Recovery:**
   - Active workers publish a heartbeat key to Redis: `worker:heartbeat:{workerId}` with `EX 30` every 15s.
   - On coordinator startup or periodic reconciliation, detect in-progress tasks belonging to dead workers, purge partial MinIO uploads, and re-queue tasks.

7. **S3 Portability:**
   - Local storage uses MinIO with `aws-sdk-go-v2`. Changing the endpoint URL to AWS S3 in production must work without a single line of code change.

8. **Incremental Documentation Rule:**
   - After **every prompt or phase**, record what was built, how it works, and the load-bearing "why" inside `decisions.md` and in an incremental file inside `phase/{N}.md` (e.g. `phase/1.md`, `phase/2.md`, `phase/3.md`).

---

## 2. Repository Layout

```
rendrift/
├── apps/
│   ├── web/                     # Next.js 14 App Router, Tailwind, HLS.js
│   │   ├── src/
│   │   ├── package.json
│   │   └── Dockerfile
│   │
│   └── api/                     # Go backend module
│       ├── cmd/
│       │   ├── api/             # Upload service & REST/SSE dashboard API
│       │   ├── planner/         # Job Planner (ffprobe & DAG builder)
│       │   ├── worker/          # Transcode worker (Go + FFmpeg stream)
│       │   ├── packager/        # HLS packager (fan-in after all resolutions)
│       │   └── aggregator/      # Progress aggregator (Kafka -> Redis -> SSE)
│       ├── internal/
│       │   ├── config/          # Central configuration
│       │   ├── database/        # Postgres connection & queries
│       │   ├── events/          # Kafka producers & consumers
│       │   ├── models/          # Domain structs & schemas
│       │   ├── queue/           # BullMQ / Redis queue client
│       │   ├── storage/         # MinIO / S3 client
│       │   └── transcoder/      # FFmpeg runner & stderr parser
│       ├── migrations/              # init.sql & schema migrations
│       ├── go.mod
│       └── Dockerfile
│
├── workers/
│   └── thumbnails/              # Python + OpenCV sidecar
│       ├── app/                 # Python worker logic
│       ├── requirements.txt
│       └── Dockerfile
│
├── shared/
│   └── contracts/               # Shared JSON schemas & event specifications
│
├── phase/                       # Incremental phase history (1.md, 2.md, ...)
├── compose.yaml                 # Docker Compose (Postgres, Redis, MinIO, Kafka)
├── decisions.md                 # Architecture Decision Records
├── CLAUDE.md                    # Assistant instructions & directives
├── AGENTS.md                    # Multi-agent collaboration protocols
├── .env.example                 # Environment variable templates
└── README.md                    # Public overview & system documentation
```

---

## 3. Standard Commands

### Infrastructure
```bash
# Start all dependencies
docker compose up -d

# Stop infrastructure
docker compose down

# Check service logs
docker compose logs -f minio kafka postgres redis
```

### Go Backend (`apps/api`)
```bash
cd apps/api

# Run API server
go run ./cmd/api

# Run Job Planner
go run ./cmd/planner

# Run Transcode Worker
go run ./cmd/worker

# Run tests
go test ./...
```

### Python Worker (`workers/thumbnails`)
```bash
cd workers/thumbnails
python -m venv venv
source venv/bin/activate # or .\venv\Scripts\Activate on Windows
pip install -r requirements.txt
python -m app.main
```

### Web Frontend (`apps/web`)
```bash
cd apps/web
pnpm install
pnpm dev
```
