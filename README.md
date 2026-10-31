# Rendrift — Distributed Media Processing Pipeline

> **The infrastructure layer behind modern video platforms.**  
> Rendrift ingests high-resolution video, transcodes it in parallel across multiple resolutions (1080p, 720p, 480p, 360p), generates an HLS adaptive bitrate stream (`master.m3u8` + 6-second `.ts` segments), extracts and scores thumbnails via a computer-vision sidecar, and streams real-time progress to a dashboard — **all without the source file ever being fully buffered in memory.**

---

## Architecture Overview

```
                                      [ CLIENT BROWSER ]
                                               │
                         ┌─────────────────────┴─────────────────────┐
                         │ HTTP Upload Stream                        │ SSE Progress & HLS
                         ▼                                           ▼
             [ Apps/API: Upload Gateway ]                [ Apps/Web: Next.js 14 ]
                         │                                           ▲
                         ├───────► Streams via io.Copy               │
                         │                   │                       │
                         ▼                   ▼                       │
                   [ PostgreSQL ]    [ MinIO Object Storage ]        │
                   (Jobs & Tasks)    (Raw & Transcoded Media)        │
                         │                                           │
                         ▼                                           │
                 [ Apache Kafka ]                                    │
           (media.jobs.created event)                                │
                         │                                           │
                         ▼                                           │
             [ Apps/API: Job Planner ]                               │
             • ffprobe metadata extract                              │
             • Creates Task DAG in Postgres                          │
             • Pushes to BullMQ & Kafka                              │
                         │                                           │
         ┌───────────────┴───────────────────────────┐               │
         ▼                                           ▼               │
[ BullMQ / Redis Queue ]                [ Kafka: media.tasks.queued ]
         │                                           │
         ▼ (Pulls tasks)                             ▼
[ Apps/API: Transcode Workers ]             [ Python Thumbnail Sidecar ]
(1080p, 720p, 480p, 360p)                   • OpenCV frame extraction
• Streams MinIO <-> FFmpeg stdin/stdout     • Laplacian variance scoring
• Parses stderr every 2s                    • Uploads thumb/best.jpg
         │                                           │
         ├─► Emits: media.tasks.progress             │
         │          │                                │
         │          ▼                                │
         │   [ Apps/API: Aggregator ]                │
         │   • Updates Redis (job:progress)          │
         │   • Broadcasts to SSE Channel ────────────┼───────────────┘
         │                                           │
         └─► Emits: media.tasks.completed            │
                    │                                │
                    ▼                                │
             [ Apps/API: HLS Packager ]              │
             • Fan-in after all resolutions land     │
             • Generates master.m3u8 & segments ─────┘
```

---

## Independent Scalability & Loose Coupling

Every component in Rendrift is decoupled by asynchronous event queues (BullMQ & Kafka) and network protocols (HTTP & SSE). No service shares memory or in-process runtimes.

| Service | Technology | Scaling Driver | Primary Responsibility |
| :--- | :--- | :--- | :--- |
| **`apps/web`** | Next.js 14, Tailwind, HLS.js | Edge / CDN / HTTP traffic | Real-time monitoring dashboard, video playback, upload UI. |
| **`apps/api (cmd/api)`** | Go (net/http) | Ingest HTTP request volume | Multipart streaming upload to MinIO, job creation, SSE delivery. |
| **`apps/api (cmd/planner)`** | Go + `ffprobe` | `media.jobs.created` Kafka lag | Extracts media duration/codec, builds DAG in Postgres. |
| **`apps/api (cmd/worker)`** | Go + FFmpeg | BullMQ Redis queue depth & CPU | Transcoding workers. Memory stays flat (~few MBs) via streaming pipes. |
| **`workers/thumbnails`** | Python + OpenCV | `media.tasks.queued` Kafka lag | Asynchronous CV sidecar. Computes Laplacian variance for sharpness. |
| **`apps/api (cmd/packager)`**| Go + FFmpeg | Completed job count | Fan-in packager creating master and variant playlists. |
| **`apps/api (cmd/aggregator)`**| Go + Redis | `media.tasks.progress` volume | Consumes high-frequency progress, offloads DB writes to Redis. |

---

## Load-Bearing Technical Decisions

- **Why stream S3 through FFmpeg instead of downloading first?**  
  Memory footprint: Buffering a 2GB file across 10 parallel jobs demands 20GB+ RAM. Piped streaming (`MinIO -> FFmpeg stdin -> stdout -> MinIO`) keeps memory flat at a few megabytes.
- **Why BullMQ for tasks but Kafka for events?**  
  BullMQ enables per-task priority (allowing short clips to jump ahead of 2-hour films), worker concurrency throttles, and exponential backoff. Kafka provides durable event replayability and multi-consumer fan-out.
- **Why a derived job status pattern?**  
  Job status is derived from task records on read: all tasks completed $\rightarrow$ `completed`; any task dead after retries $\rightarrow$ `failed`; otherwise $\rightarrow$ `processing`. This eliminates distributed lock contention and dual-source-of-truth drift.
- **Why an async Python CV sidecar?**  
  OpenCV's Python ecosystem is unmatched for image processing. Isolating it as an asynchronous sidecar ensures that thumbnail ranking delays or failures never halt video delivery.
- **Why stderr parsing for progress?**  
  FFmpeg emits `frame=`, `fps=`, and `time=` to stderr. Parsing this in a goroutine provides sub-second progress updates pushed to Redis and SSE without polling PostgreSQL.

---

## Quickstart

### 1. Prerequisites
- Docker & Docker Compose
- Go 1.22+ (for local development)
- Node.js 20+ & pnpm (for web frontend)

### 2. Boot Infrastructure
```bash
# Clone the repository
git clone https://github.com/raghav/rendrift.git
cd rendrift

# Copy environment variables
cp .env.example .env

# Start Postgres, Redis, MinIO, Zookeeper, and Kafka
docker compose up -d
```

The auto-initialization containers will automatically:
- Create the `rendrift` PostgreSQL schema (`jobs` & `tasks` tables).
- Create the `rendrift` MinIO storage bucket.
- Provision all 5 Kafka topics with correct retention periods.

### 3. Verify Running Services
- **MinIO Console:** [http://localhost:9001](http://localhost:9001) (`minioadmin` / `minioadmin`)
- **Postgres:** `localhost:5432` (`rendrift` / `postgres` / `postgres`)
- **Redis:** `localhost:6379`
- **Kafka:** `localhost:9092`
