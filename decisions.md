# Rendrift — Architecture Decision Records (ADR) & Engineering Decisions Log

This document records all architectural, technical, and implementation decisions made in Rendrift, detailing **what** was built, **why** that path was chosen, and the trade-offs involved.

---

## ADR Index

- [ADR-001: Distributed Streaming I/O Pipeline over Local Buffering](#adr-001-distributed-streaming-io-pipeline-over-local-buffering)
- [ADR-002: Dual Messaging Topology: BullMQ (Execution) + Kafka (Event Bus)](#adr-002-dual-messaging-topology-bullmq-execution--kafka-event-bus)
- [ADR-003: Derived Job Status Pattern (Single Source of Truth)](#adr-003-derived-job-status-pattern-single-source-of-truth)
- [ADR-004: Decoupled Async Python CV Sidecar for Thumbnails](#adr-004-decoupled-async-python-cv-sidecar-for-thumbnails)
- [ADR-005: Real-Time Progress via FFmpeg Stderr Goroutine Parsing](#adr-005-real-time-progress-via-ffmpeg-stderr-goroutine-parsing)
- [ADR-006: Monorepo Modular Structure with Independent Deployables](#adr-006-monorepo-modular-structure-with-independent-deployables)
- [ADR-007: Containerized Infrastructure Composition (Docker Compose)](#adr-007-containerized-infrastructure-composition-docker-compose)
- [ADR-008: Zero-Shared-Runtime Loose Coupling & Independent Scalability](#adr-008-zero-shared-runtime-loose-coupling--independent-scalability)
- [ADR-009: Worker Crash Recovery via Redis Heartbeat TTL & DLQ Exponential Backoff](#adr-009-worker-crash-recovery-via-redis-heartbeat-ttl--dlq-exponential-backoff)
- [ADR-010: Complete Fleet Telemetry & Manual Task Recovery Over REST API](#adr-010-complete-fleet-telemetry--manual-task-recovery-over-rest-api)
- [ADR-011: Interactive Video Replay Controls & Pipeline Simulation Harness](#adr-011-interactive-video-replay-controls--pipeline-simulation-harness)
- [ADR-012: S3 Transfer Manager for Chunked Unseekable Streams & Schema Nullability Fixes](#adr-012-s3-transfer-manager-for-chunked-unseekable-streams--schema-nullability-fixes)
- [ADR-013: Zero-Buffer S3/MinIO HTTP Range Demuxing & SSE Connection Synchronization](#adr-013-zero-buffer-s3minio-http-range-demuxing--sse-connection-synchronization)
- [ADR-014: Dual-Channel Real-Time State Convergence & Smart Heuristic AI Fallback](#adr-014-dual-channel-real-time-state-convergence--smart-heuristic-ai-fallback)
- [ADR-015: SaaS Multi-Tenant Authentication & Public Video Showcase Streaming](#adr-015-saas-multi-tenant-authentication--public-video-showcase-streaming)
- [ADR-016: Next.js Edge Middleware, Dynamic Pages & Dual Cookie/Header Auth](#adr-016-nextjs-edge-middleware-dynamic-pages--dual-cookieheader-auth)
- [ADR-017: Cursor Editorial Design System & Webpack Factory Desync Fix](#adr-017-cursor-editorial-design-system--webpack-factory-desync-fix)
- [ADR-018: End-to-End Testing with Playwright & Actual Media Fixtures](#adr-018-end-to-end-testing-with-playwright--actual-media-fixtures)

---

### ADR-001: Distributed Streaming I/O Pipeline over Local Buffering
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Transcoding 4K/1080p source files (often 2GB–10GB+) can quickly exhaust memory or local disk if whole files are buffered before processing.
- **Decision:** Stream MinIO S3 object bytes directly into FFmpeg's `stdin` via `io.Copy`, and stream FFmpeg's `stdout` directly back to MinIO via `io.Pipe`.
- **Why / Rationale:** Keeps worker memory usage bounded to a few megabytes regardless of file size. Eliminates local disk I/O bottlenecks and temporary disk cleanup headaches.
- **Trade-offs:** Requires strict handling of stream EOF, backpressure, and broken pipe errors if FFmpeg terminates early.

---

### ADR-002: Dual Messaging Topology: BullMQ (Execution) + Kafka (Event Bus)
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** We need task queuing with priority, retries, and concurrency limits, as well as an immutable, replayable event log for downstream fan-out.
- **Decision:** Use **BullMQ (backed by Redis)** for task queuing and worker concurrency, and **Apache Kafka** for the event log and pub/sub fan-out across independent services (`media.jobs.created`, `media.tasks.queued`, `media.tasks.progress`, `media.tasks.completed`, `media.tasks.failed`).
- **Why / Rationale:** BullMQ provides first-class job priority (allowing short video clips to jump ahead of 2-hour films), exponential backoff retries, and worker heartbeat crash detection. Kafka provides durable retention, partitions for horizontal consumer scale, and decouples workers from progress aggregation and HLS packaging.
- **Trade-offs:** Running both Redis and Kafka introduces slightly more infrastructure surface area, but each component plays directly to its core strength without compromise.

---

### ADR-003: Derived Job Status Pattern (Single Source of Truth)
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** When a job consists of multiple parallel subtasks (1080p, 720p, 480p, 360p, thumbnail, HLS packaging), synchronizing a parent `jobs.status` column across distributed workers leads to race conditions and requires distributed locks.
- **Decision:** Derive the top-level job status on-the-fly at query time based strictly on the subtask states in the `tasks` table:
  - All tasks `completed` $\rightarrow$ `completed`
  - Any task `failed` after max retry attempts $\rightarrow$ `failed`
  - Any task `processing` or `queued` $\rightarrow$ `processing`
  - Otherwise $\rightarrow$ `pending`
- **Why / Rationale:** Eliminates dual sources of truth, removes the need for distributed transactions/mutexes, and guarantees that the job status can never become out of sync with actual task progress.

---

### ADR-004: Decoupled Async Python CV Sidecar for Thumbnails
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Thumbnail generation requires computer vision frame scoring (Laplacian variance for sharpness and brightness histogram).
- **Decision:** Isolate thumbnail processing in an independent Python service consuming from `media.tasks.queued` rather than bundling it into the Go video transcode worker.
- **Why / Rationale:** Python has the most mature, battle-tested OpenCV bindings. By isolating it as an async sidecar, any failure, delay, or heavy CPU spike in OpenCV never impacts or delays the critical video transcoding and HLS stream delivery path.

---

### ADR-005: Real-Time Progress via FFmpeg Stderr Goroutine Parsing
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Users require real-time per-resolution progress percentages in the UI, but database polling every second creates write amplification on PostgreSQL.
- **Decision:** Transcode workers spawn a lightweight goroutine parsing FFmpeg's `stderr` lines (`frame=`, `fps=`, `time=00:01:23.45`). The worker calculates progress (`time / duration_s`) and publishes a message to `media.tasks.progress` every 2 seconds. The Progress Aggregator consumes this, stores transient state in Redis (`job:progress:{jobId}`), and pushes updates to the frontend via Server-Sent Events (SSE).
- **Why / Rationale:** Zero database polling or writes for ephemeral progress. Redis handles write-heavy high-frequency updates, while Postgres stores only durable lifecycle milestones (`pending`, `completed`, `failed`).

---

### ADR-006: Monorepo Modular Structure with Independent Deployables
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Rendrift contains a Next.js web client, multiple Go service binaries (API, Planner, Worker, Packager, Aggregator), and a Python sidecar.
- **Decision:** Adopt a monorepo structure with clear boundaries:
  - `apps/web`: Next.js 14 App Router dashboard
  - `apps/api`: Go module with multiple entrypoints in `cmd/` sharing `internal/` packages
  - `workers/thumbnails`: Python + OpenCV sidecar
  - `shared/`: Cross-service event schemas and protobuf/JSON contracts
  - `apps/api/migrations/`: Database initialization and schema migrations
- **Why / Rationale:** Simplifies end-to-end local development, allows shared domain logic and type safety across Go binaries, and enables each service to be built into its own container image independently.

---

### ADR-007: Containerized Infrastructure Composition (Docker Compose)
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Developers need a turnkey command to spin up Postgres, Redis, MinIO, Zookeeper, and Kafka with correct buckets, topics, and tables pre-configured.
- **Decision:** Provide a unified `compose.yaml` featuring auto-initialization sidecars (`minio-init` using `minio/mc`, and `kafka-init` using `cub` and `kafka-topics`) plus PostgreSQL SQL schema mount.
- **Why / Rationale:** Zero manual provisioning required. Running `docker compose up -d` brings up all 5 infrastructure components ready for development immediately.

---

### ADR-008: Zero-Shared-Runtime Loose Coupling & Independent Scalability
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** If the frontend, API server, transcode workers, and AI sidecars share runtime environments, in-memory state, or monolithic build chains, scaling the CPU-intensive transcoding workers will needlessly redeploy or overload the API and web frontend.
- **Decision:** Enforce absolute loose coupling across all architectural tiers:
  1. **Frontend (`apps/web`):** Connects strictly via standard HTTP multipart upload and Server-Sent Events (SSE). Built with Next.js `output: 'standalone'` into an isolated container that can deploy to Vercel, AWS ECS, or Kubernetes without any Go or Python dependencies.
  2. **API Gateway (`apps/api/cmd/api`):** Completely stateless. It never invokes FFmpeg or runs video transcoding. Its only job is streaming uploads to MinIO and broadcasting events. Scales horizontally on HTTP request volume.
  3. **Transcoding Fleet (`apps/api/cmd/worker`):** Headless background workers compiled as independent binaries with FFmpeg runtime. Scaled independently based on BullMQ queue depth and host CPU utilization.
  4. **Job Planner (`apps/api/cmd/planner`):** Dedicated Kafka consumer reading `media.jobs.created`. Scales on partition count/lag.
  5. **HLS Packager (`apps/api/cmd/packager`):** Dedicated event consumer executing only the fan-in assembly stage.
  6. **Thumbnail Worker (`workers/thumbnails`):** Separate Python container running OpenCV, communicating exclusively over Kafka and MinIO.
- **Why / Rationale:** Allows each component to be versioned, deployed, and autoscaled with its own optimal compute profile (e.g., compute-optimized EC2 / Kubernetes nodes for transcode workers, memory-optimized for Redis/Kafka, and standard serverless/lightweight containers for the Next.js web and Go API).
- **Trade-offs:** Requires strict adherence to versioned network contracts (HTTP, SSE, and Kafka JSON schemas in `shared/contracts`), preventing internal in-process shortcuts.

---

### ADR-009: Worker Crash Recovery via Redis Heartbeat TTL & DLQ Exponential Backoff
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Transcoding is a long-running, CPU-heavy process. A worker node can crash unexpectedly (OOM, spot instance termination, or network interruption), leaving a task in `processing` indefinitely with partial, corrupted artifacts in MinIO.
- **Decision:**
  1. **Liveliness Heartbeat:** Active workers publish a pulse to Redis (`worker:heartbeat:{workerID}`) with `EX 30` refreshed every 15 seconds. If a worker terminates, its heartbeat key naturally expires after 30 seconds.
  2. **Orphaned Task Reconciliation:** The coordinator detects tasks whose owning worker key has expired, purges partial MinIO uploads, resets status to `queued`, and requeues the task.
  3. **Dead-Letter Queue (DLQ) & Exponential Backoff:** Tasks emitting `media.tasks.failed` are picked up by the DLQ retry worker. Retries are scheduled with exponential backoff ($T = 2^{\text{attempts}-1} \times 2\text{s}$) up to a maximum of 3 attempts. Upon reaching max attempts, the task is marked permanently failed, causing the derived job status to reflect failure immediately.
- **Why / Rationale:** Prevents zombie tasks from hanging the DAG forever, cleans up corrupted partial video files from storage, and ensures transient worker failures self-heal without manual operator intervention.
- **Trade-offs:** Requires workers to maintain an active connection to Redis alongside Kafka.

---

### ADR-010: Complete Fleet Telemetry & Manual Task Recovery Over REST API
- **Date:** 2026-10-31
- **Status:** Accepted
- **Context:** Operators viewing the web dashboard need real-time insight into worker node health and the ability to manually trigger a retry on stalled or failed DAG tasks without direct database or Kafka command line access.
- **Decision:**
  1. Provide `GET /api/v1/workers` discovering ephemeral Redis worker heartbeat keys (`worker:heartbeat:*`) and rendering nodes in `<WorkerFleetStatus />`.
  2. Provide `POST /api/v1/jobs/{jobId}/retry` executing atomic reset of failed tasks in PostgreSQL and re-emitting priority messages to Kafka topic `media.tasks.queued`.
- **Why / Rationale:** Delivers comprehensive operational observability and control via standard decoupled REST endpoints, keeping the web dashboard completely stateless and loosely coupled.
- **Trade-offs:** Requires the API Gateway to maintain a lightweight Redis client for key scanning in addition to PostgreSQL and Kafka.

---

### ADR-011: Interactive Video Replay Controls & Pipeline Simulation Harness
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** Viewers evaluating processed media need complete control over video playback, including seeking, scrubbing, repeating, and restarting completed streams. In addition, developers need an executable test harness to simulate the entire DAG without waiting for physical video uploads.
- **Decision:**
  1. Enhance `HLSPlayer` with an interactive scrubber timeline, ±10s skips, dedicated `RotateCcw` restart button, loop toggle, and an end-of-stream replay overlay.
  2. Implement `cmd/simulator` to model the full video processing DAG lifecycle with parallel progress ticks, barrier synchronization, and derived job state completion.
- **Why / Rationale:** Provides full playback fidelity for end users and an instant local verification harness for engineers testing the distributed event loop.
- **Trade-offs:** Adds slight client-side state overhead in the video player component for tracking playback progress and duration.

---

### ADR-012: S3 Transfer Manager for Chunked Unseekable Streams & Schema Nullability Fixes
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** Streaming multipart uploads without RAM buffering creates unseekable `io.Reader` streams. Under AWS SDK v2, standard `PutObject` attempts to compute SHA-256 header checksums which fails on unseekable streams over non-TLS connections. In addition, PostgreSQL queries scanning `NULL` database values into non-pointer Go types threw runtime scan errors.
- **Decision:**
  1. Adopt `github.com/aws/aws-sdk-go-v2/feature/s3/manager` (`manager.Uploader`) with a 10MB chunking buffer and concurrency limit of 2 for zero-memory multipart uploads.
  2. Transition `OutputPrefix` in `models.Job` to `*string` and add `created_at TIMESTAMPTZ DEFAULT now()` to the `tasks` table.
- **Why / Rationale:** Guarantees zero-buffer streaming I/O directly into MinIO while ensuring robust PostgreSQL row scanning across optional and nullable columns.
- **Trade-offs:** Introduces `s3/manager` dependency to handle multipart chunk coordination.

---

### ADR-013: Zero-Buffer S3/MinIO HTTP Range Demuxing & SSE Connection Synchronization
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** Standard MP4 video files place container index metadata (`moov` atom) at the tail of the file. Streaming through an unseekable stdin pipe (`pipe:0`) causes FFmpeg demuxing failure with `Invalid data found when processing input`. Additionally, frontend clients connecting via SSE showed a persistent `CONNECTING` badge if no immediate lifecycle events were in flight.
- **Decision:**
  1. Leverage MinIO's native HTTP Range header support (`Accept-Ranges: bytes`) by supplying FFmpeg directly with the internal IPv4 object storage URL (`http://127.0.0.1:9000/{bucket}/{sourceKey}`). FFmpeg fetches the `moov` atom via range requests in milliseconds while maintaining an $O(1)$ streaming memory profile.
  2. Implement instant task snapshot flushing in `handleSSEProgress` so newly subscribed clients immediately transition to `LIVE SSE` status.
  3. Include an integrated single-frame FFmpeg fallback in `cmd/worker` for thumbnail tasks when external CV workers are not actively connected.
- **Why / Rationale:** Eliminates transcoding stalling on MP4 container structures, guarantees instantaneous frontend state convergence, and enforces 100% pipeline reliability without violating zero in-memory buffering invariants.
- **Trade-offs:** FFmpeg requires network route accessibility to MinIO's HTTP API endpoint.

---

### ADR-014: Dual-Channel Real-Time State Convergence & Smart Heuristic AI Fallback
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** Sole reliance on unbuffered EventSource SSE streams left the UI vulnerable to stale state (`0% PENDING`) when clients connected after task completion or during transient browser re-renders. Additionally, requiring third-party AI keys for thumbnail ranking hindered out-of-the-box local developer workflows.
- **Decision:**
  1. Pair SSE with an immediate REST database hydration query (`GET /api/v1/jobs/${jobId}`) and a 2.5s fallback polling tick in `useSSE`, ensuring immediate UI convergence upon page load.
  2. Implement SQL aggregation in `ListRecentJobs` via `BOOL_AND(t.status = 'completed')` to dynamically derive status directly in PostgreSQL.
  3. Deploy local OpenCV and multi-frame FFmpeg keyframe variance extraction as the primary thumbnail engine, making external cloud AI keys strictly optional.
  4. Redesign dashboard components with responsive 2-column layouts, glowing status badges, and direct MP4 fallback for the HLS player.
- **Why / Rationale:** Delivers resilient real-time state visualization, eliminates broken card overlapping, and guarantees seamless out-of-the-box operation with zero external cloud dependencies.

---

### ADR-015: SaaS Multi-Tenant Authentication & Public Video Showcase Streaming
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** The platform required evolution from an internal pipeline console into a complete SaaS product. This demanded multi-tenant user accounts (sign-up, login, JWT token auth, bcrypt hashing), a public video discovery page showcasing transcoded media, user attribution, and adaptive bitrate streaming delivered directly via zero-buffer API gateways.
- **Decision:**
  1. **Authentication Layer:** Implement standard bcrypt password hashing (cost 10) and HMAC-SHA256 JWT tokens with 7-day expiration. Introduce a `users` table linked to `jobs.user_id` with parameterized SQL queries. Provide a 1-click demo login option (`demo@rendrift.io` / `password123`) for frictionless evaluation.
  2. **Public Video Discovery Feed:** Expose `GET /api/v1/videos` and `GET /api/v1/videos/{jobId}` returning public completed streams with creator identity, duration, views, high-res thumbnail posters, and playback URLs.
  3. **Zero-Buffer Media Streaming Endpoint:** Add `GET /api/v1/stream/{path...}` in the Go API supporting HTTP Range partial content (`206 Partial Content`), serving `.m3u8` playlists and fragmented `.mp4` chunks directly from MinIO with CORS headers and zero RAM buffering.
  4. **Multi-Tab SaaS Experience:** Re-architect Next.js frontend into 4 synchronized views: **Explore Showcase** (video discovery grid), **Studio Ingest** (upload form and live DAG execution), **Watch View** (cinema-grade HLS player with multi-bitrate level selector), and **Cluster Fleet** (worker heartbeat health telemetry).
- **Why / Rationale:** Delivers a complete, polished modern SaaS experience meeting consumer-facing usability standards while maintaining strict compliance with the core zero-buffer streaming and derived-state architectural invariants.
- **Trade-offs:** Requires maintaining JWT lifecycle and auth state across client sessions.

---

### ADR-016: Next.js Edge Middleware, Dynamic Pages & Dual Cookie/Header Auth
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** Consolidating application features into a single tabbed page hindered deep-linking, SEO optimization, bookmarking, and edge-level route protection. Additionally, APIs only accepting `Authorization: Bearer <token>` in headers complicated server-side rendering (SSR) and Edge middleware inspection without client-side JavaScript execution.
- **Decision:**
  1. **Next.js Edge Middleware (`middleware.ts`):** Enforce route protection on creator routes (`/studio`) at the edge by inspecting `rendrift_token` cookies before HTML streaming begins. Provide seamless redirects to `/login?redirect=...` and route aliases (`/signin` $\rightarrow$ `/login`, `/signup` $\rightarrow$ `/register`).
  2. **Dedicated App Router Pages:** Decompose client views into canonical Next.js App Router paths: `/explore` (public feed), `/watch/[id]` (cinema playback with dynamic route parameter), `/studio` (ingest form + DAG monitor), `/fleet` (telemetry), `/login`, and `/register`.
  3. **Dual Cookie and Header Auth:** Support both HTTP cookies (`rendrift_token`) and `Authorization: Bearer <token>` headers across all Go API endpoints. The client automatically syncs tokens between `localStorage` and `document.cookie`.
  4. **Structured JSON Errors:** Standardize all backend error payloads on `{ "error": "..." }` with appropriate HTTP status codes, preventing client JSON parse errors.
- **Why / Rationale:** Delivers full URL deep-linking, edge-enforced security, zero client flicker on protected routes, and standard REST API conventions.
- **Trade-offs:** Requires maintaining parity between cookie and header authentication mechanisms.

---

### ADR-017: Cursor Editorial Design System & Webpack Factory Desync Fix
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** The application utilized an aggressive dark-mode aesthetic with cyan and emerald neon badges that lacked developer-brand calm. Concurrently, a runtime error `TypeError: Cannot read properties of undefined (reading 'call')` was encountered in Webpack module factory compilation, exacerbated by optional callback invocation in `JobHistory.tsx` and Windows symlink limitations with Next.js `output: 'standalone'`.
- **Decision:**
  1. **Cursor Editorial Design Analysis System:** Adopt Cursor's quietly confident developer-tools design tokens:
     - Warm-cream editorial canvas floor (`#f7f7f4` / `canvas-soft: #fafaf7`) instead of dark IDE atmosphere.
     - Warm near-black ink (`#26251e`) for body and display headings.
     - Display weight set to 400 with negative letter spacing (`-2.16px` for mega, `-0.72px` for lg).
     - Single brand voltage color: **Cursor Orange** (`#f54e00`, active `#d04200`) reserved for primary CTAs and brand identity.
     - Signature pastel AI-action timeline pills (thinking: `#dfa88f`, grep: `#9fc9a2`, read: `#9fbbe0`, edit: `#c0a8dd`, done: `#c08532`) mapped directly to DAG stage telemetry.
     - Hairline-only depth (`#e6e5e0`), zero drop shadows, 8px CTA radius, and JetBrains Mono monospace code surfaces.
  2. **Webpack Module Resolution & Standalone Config Fix:**
     - Guarded optional event callbacks `onSelectJob` and `currentJobId` in `JobHistory.tsx`.
     - Made `output: standalone` conditional on `process.env.NEXT_STANDALONE` in `next.config.js` to avoid Windows development symlink EPERM failures.
     - Cleaned stale development chunks and rebuilt Tailwind color scale and font mapping.
- **Why / Rationale:** Delivers a refined, magazine-grade developer tools UI aligned with Cursor's design specifications while eliminating client runtime crashes.
- **Trade-offs:** Custom styling migration across all front-end components.

---

### ADR-018: End-to-End Testing with Playwright & Actual Media Fixtures
- **Date:** 2026-11-01
- **Status:** Accepted
- **Context:** The Rendrift platform evolved into a multi-tenant SaaS media engine spanning Next.js Edge middleware, Go REST streaming gateways, MinIO S3 object storage, BullMQ task runners, and Kafka event brokers. Manual browser verification was insufficient to prevent regressions across auth state, video ingestion, SSE telemetry, and adaptive playback.
- **Decision:**
  1. **Playwright Test Runner:** Install `@playwright/test` and Chromium headless runner in `apps/web`.
  2. **Actual MP4 Media Fixture:** Use FFmpeg to generate a synthetically valid 720p H.264/AAC MP4 media fixture (`apps/web/tests/fixtures/test_sample.mp4`) instead of mocked binary buffers.
  3. **Comprehensive Test Suites:**
     - `tests/auth.spec.ts`: Edge middleware route protection (`/studio` redirect to `/login`), URL aliases (`/signin`, `/signup`), 1-click demo login, credentials login, and logout.
     - `tests/showcase.spec.ts`: Public video feed (`/explore`), search query matching, resolution tier filters (`1080p`, `720p`, `all`), and navigation into cinema view.
     - `tests/studio-ingest.spec.ts`: End-to-end video ingest with the real MP4 fixture, title customization, VIP queue priority, real MinIO upload via zero-buffer Go stream, Job ID assignment, and DAG task rendering with Cursor pastel timeline pills.
     - `tests/watch-stream.spec.ts`: Dynamic cinema route (`/watch/[id]`), HLS video player initialization, OpenCV Laplacian variance thumbnail picker, ABR stream manifest specifications, direct MP4 download link, and clipboard share action.
     - `tests/fleet.spec.ts`: Worker fleet heartbeat telemetry (`EX 30s` Redis TTL) and PostgreSQL job audit trail inspection.
- **Why / Rationale:** Validates the entire distributed media processing stack with actual data without mocking critical I/O pipelines.
- **Trade-offs:** Running browser automation requires headless Chromium binary installation and running dev servers.
