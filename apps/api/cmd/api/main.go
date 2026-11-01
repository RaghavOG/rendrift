package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/google/uuid"
	"github.com/raghav/rendrift/apps/api/internal/config"
	"github.com/raghav/rendrift/apps/api/internal/database"
	"github.com/raghav/rendrift/apps/api/internal/events"
	"github.com/raghav/rendrift/apps/api/internal/models"
	"github.com/raghav/rendrift/apps/api/internal/storage"
	"github.com/redis/go-redis/v9"
)

type Server struct {
	cfg     *config.Config
	db      database.Repository
	storage storage.StorageClient
	events  events.Producer
	redis   *redis.Client
}

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	// Initialize Storage
	store, err := storage.NewS3Storage(ctx, cfg)
	if err != nil {
		log.Printf("[Init] Warning: MinIO initialization deferred: %v", err)
	}

	// Initialize Database
	repo, err := database.NewPostgresRepository(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Printf("[Init] Warning: PostgreSQL initialization deferred: %v", err)
	}
	defer func() {
		if repo != nil {
			repo.Close()
		}
	}()

	// Initialize Kafka Producer
	kafkaProd := events.NewKafkaProducer(cfg.KafkaBrokers)
	defer kafkaProd.Close()

	// Initialize Redis Client for Worker Heartbeats
	var rdb *redis.Client
	if cfg.RedisURL != "" {
		if opt, err := redis.ParseURL(cfg.RedisURL); err == nil {
			rdb = redis.NewClient(opt)
			defer rdb.Close()
		}
	}

	srv := &Server{
		cfg:     cfg,
		db:      repo,
		storage: store,
		events:  kafkaProd,
		redis:   rdb,
	}

	mux := http.NewServeMux()

	// Health check
	mux.HandleFunc("GET /healthz", srv.handleHealth)

	// Media Ingest Endpoint (Multipart Streaming via io.Copy)
	mux.HandleFunc("POST /api/v1/upload", srv.handleUpload)

	// Job Query Endpoints
	mux.HandleFunc("GET /api/v1/jobs", srv.handleListJobs)
	mux.HandleFunc("GET /api/v1/jobs/{jobId}", srv.handleGetJob)

	// Worker Fleet Health Status (Heartbeat discovery)
	mux.HandleFunc("GET /api/v1/workers", srv.handleListWorkers)

	// Manual Job Retry Endpoint
	mux.HandleFunc("POST /api/v1/jobs/{jobId}/retry", srv.handleRetryJob)

	// Server-Sent Events (SSE) Live Progress Stream
	mux.HandleFunc("GET /api/v1/jobs/{jobId}/progress", srv.handleSSEProgress)

	handler := srv.corsMiddleware(mux)

	serverAddr := fmt.Sprintf(":%s", cfg.Port)
	httpServer := &http.Server{
		Addr:         serverAddr,
		Handler:      handler,
		ReadTimeout:  30 * time.Minute, // Support multi-gigabyte uploads
		WriteTimeout: 30 * time.Minute,
	}

	// Graceful shutdown listener
	go func() {
		sigChan := make(chan os.Signal, 1)
		signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
		<-sigChan
		log.Println("[Server] Shutting down gracefully...")
		shutdownCtx, shutdownCancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer shutdownCancel()
		_ = httpServer.Shutdown(shutdownCtx)
		cancel()
	}()

	log.Printf("[Rendrift API] Server running on %s (env: %s)...", serverAddr, cfg.Env)
	if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("Server failed: %v", err)
	}
}

// corsMiddleware allows Next.js frontend communication
func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusOK)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"status":  "ok",
		"service": "rendrift-api",
		"time":    time.Now().UTC().Format(time.RFC3339),
	})
}

// handleUpload streams video directly to MinIO using io.Copy (never buffering in RAM).
func (s *Server) handleUpload(w http.ResponseWriter, r *http.Request) {
	// Parse multipart stream
	reader, err := r.MultipartReader()
	if err != nil {
		http.Error(w, fmt.Sprintf("invalid multipart payload: %v", err), http.StatusBadRequest)
		return
	}

	jobID := uuid.New().String()
	workspaceID := r.Header.Get("X-Workspace-ID")
	if workspaceID == "" {
		workspaceID = "00000000-0000-0000-0000-000000000001" // Default workspace
	}

	priority := 5
	if pStr := r.URL.Query().Get("priority"); pStr != "" {
		if pVal, err := strconv.Atoi(pStr); err == nil && pVal >= 1 && pVal <= 10 {
			priority = pVal
		}
	}

	var sourceKey string
	var filename string
	uploaded := false

	// Iterate through multipart parts
	for {
		part, err := reader.NextPart()
		if err == io.EOF {
			break
		}
		if err != nil {
			http.Error(w, fmt.Sprintf("stream reading error: %v", err), http.StatusInternalServerError)
			return
		}

		// Look for the file upload field
		if part.FormName() == "file" || part.FileName() != "" {
			filename = part.FileName()
			cleanName := filepath.Base(filename)
			sourceKey = fmt.Sprintf("uploads/raw/%s/%s", jobID, cleanName)

			log.Printf("[Ingest] Streaming upload start: Job %s -> MinIO key %s", jobID, sourceKey)

			// Invariant Rule #1: Stream directly to MinIO via io.Copy
			if s.storage != nil {
				contentType := part.Header.Get("Content-Type")
				if err := s.storage.StreamUpload(r.Context(), s.cfg.MinioBucket, sourceKey, part, contentType); err != nil {
					log.Printf("[Ingest] Storage upload error: %v", err)
					http.Error(w, fmt.Sprintf("failed to stream to storage: %v", err), http.StatusInternalServerError)
					return
				}
			}
			uploaded = true
			break
		}
	}

	if !uploaded {
		http.Error(w, "missing video 'file' in multipart form", http.StatusBadRequest)
		return
	}

	// 2. Persist durable job record in Postgres
	job := &models.Job{
		ID:          jobID,
		WorkspaceID: workspaceID,
		Status:      models.StatusPending,
		SourceKey:   sourceKey,
		Priority:    priority,
		CreatedAt:   time.Now().UTC(),
	}

	if s.db != nil {
		if err := s.db.CreateJob(r.Context(), job); err != nil {
			log.Printf("[Ingest] Database insert warning: %v", err)
		}
	}

	// 3. Emit Kafka event to media.jobs.created
	event := models.MediaJobsCreatedEvent{
		JobID:       jobID,
		WorkspaceID: workspaceID,
		SourceKey:   sourceKey,
		Priority:    priority,
		Timestamp:   time.Now().UTC(),
	}

	if s.events != nil {
		if err := s.events.PublishJobCreated(r.Context(), event); err != nil {
			log.Printf("[Ingest] Kafka publish warning: %v", err)
		}
	}

	log.Printf("[Ingest] Job %s registered successfully. Source: %s", jobID, sourceKey)

	// 4. Return non-blocking HTTP 201 response immediately
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusCreated)
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"jobId":       jobID,
		"workspaceId": workspaceID,
		"sourceKey":   sourceKey,
		"filename":    filename,
		"status":      models.StatusPending,
		"priority":    priority,
		"createdAt":   job.CreatedAt,
	})
}

// handleListJobs returns recent video transcoding jobs
func (s *Server) handleListJobs(w http.ResponseWriter, r *http.Request) {
	limit := 20
	if lStr := r.URL.Query().Get("limit"); lStr != "" {
		if lVal, err := strconv.Atoi(lStr); err == nil && lVal > 0 {
			limit = lVal
		}
	}

	var jobs []models.Job
	if s.db != nil {
		var err error
		jobs, err = s.db.ListRecentJobs(r.Context(), limit)
		if err != nil {
			log.Printf("[API] List jobs error: %v", err)
		}
	}

	if jobs == nil {
		jobs = []models.Job{}
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(jobs)
}

// handleGetJob returns a job and its associated tasks with derived status
func (s *Server) handleGetJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if jobID == "" {
		http.Error(w, "missing jobId", http.StatusBadRequest)
		return
	}

	if s.db == nil {
		http.Error(w, "database not configured", http.StatusServiceUnavailable)
		return
	}

	job, tasks, err := s.db.GetJobWithTasks(r.Context(), jobID)
	if err != nil {
		http.Error(w, fmt.Sprintf("job not found: %v", err), http.StatusNotFound)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"job":   job,
		"tasks": tasks,
	})
}

// handleSSEProgress establishes a real-time Server-Sent Events stream for a specific jobId
func (s *Server) handleSSEProgress(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if jobID == "" {
		http.Error(w, "missing jobId", http.StatusBadRequest)
		return
	}

	flusher, ok := w.(http.Flusher)
	if !ok {
		http.Error(w, "streaming unsupported", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no")

	// Send initial handshake ping
	fmt.Fprintf(w, "event: init\ndata: {\"jobId\":\"%s\",\"status\":\"connected\"}\n\n", jobID)
	flusher.Flush()

	// Stream initial task states immediately upon connection
	if s.db != nil {
		if job, tasks, err := s.db.GetJobWithTasks(r.Context(), jobID); err == nil {
			for _, t := range tasks {
				fmt.Fprintf(w, "event: progress\ndata: {\"taskId\":\"%s\",\"taskType\":\"%s\",\"pct\":%d,\"status\":\"%s\"}\n\n", t.ID, t.Type, t.Progress, t.Status)
			}
			if job.Status == models.StatusCompleted {
				fmt.Fprintf(w, "event: job_complete\ndata: {\"jobId\":\"%s\"}\n\n", jobID)
			}
			flusher.Flush()
		}
	}

	ticker := time.NewTicker(1 * time.Second)
	defer ticker.Stop()

	notify := r.Context().Done()
	for {
		select {
		case <-notify:
			return
		case <-ticker.C:
			// Stream current task progression to connected subscriber
			if s.db != nil {
				if job, tasks, err := s.db.GetJobWithTasks(r.Context(), jobID); err == nil {
					for _, t := range tasks {
						fmt.Fprintf(w, "event: progress\ndata: {\"taskId\":\"%s\",\"taskType\":\"%s\",\"pct\":%d,\"status\":\"%s\"}\n\n", t.ID, t.Type, t.Progress, t.Status)
					}
					if job.Status == models.StatusCompleted {
						fmt.Fprintf(w, "event: job_complete\ndata: {\"jobId\":\"%s\"}\n\n", jobID)
					}
					flusher.Flush()
				}
			}

			// Heartbeat keepalive
			fmt.Fprintf(w, "event: ping\ndata: {\"ts\":\"%s\"}\n\n", time.Now().UTC().Format(time.RFC3339))
			flusher.Flush()
		}
	}
}

type WorkerNodeResponse struct {
	ID            string `json:"id"`
	Type          string `json:"type"`
	Status        string `json:"status"`
	ActiveTask    string `json:"activeTask,omitempty"`
	LastHeartbeat string `json:"lastHeartbeat"`
}

// handleListWorkers queries Redis for active worker heartbeats
func (s *Server) handleListWorkers(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")

	if s.redis == nil {
		_ = json.NewEncoder(w).Encode([]WorkerNodeResponse{})
		return
	}

	keys, err := s.redis.Keys(r.Context(), "worker:heartbeat:*").Result()
	if err != nil {
		log.Printf("[API] Redis keys scan error: %v", err)
		_ = json.NewEncoder(w).Encode([]WorkerNodeResponse{})
		return
	}

	var workers []WorkerNodeResponse
	now := time.Now().UTC()

	for _, k := range keys {
		workerID := strings.TrimPrefix(k, "worker:heartbeat:")
		val, err := s.redis.Get(r.Context(), k).Result()
		if err != nil {
			continue
		}

		lastHb := "Active"
		t, parseErr := time.Parse(time.RFC3339, val)
		if parseErr == nil {
			diff := now.Sub(t)
			if diff < 5*time.Second {
				lastHb = "Just now"
			} else {
				lastHb = fmt.Sprintf("%ds ago", int(diff.Seconds()))
			}
		}

		wType := "transcode"
		if strings.Contains(workerID, "cv") || strings.Contains(workerID, "thumb") {
			wType = "thumbnail"
		} else if strings.Contains(workerID, "pack") {
			wType = "packager"
		} else if strings.Contains(workerID, "plan") {
			wType = "planner"
		}

		workers = append(workers, WorkerNodeResponse{
			ID:            workerID,
			Type:          wType,
			Status:        "healthy",
			LastHeartbeat: lastHb,
		})
	}

	if workers == nil {
		workers = []WorkerNodeResponse{}
	}

	_ = json.NewEncoder(w).Encode(workers)
}

// handleRetryJob resets failed tasks in the PostgreSQL tasks table and re-publishes to Kafka
func (s *Server) handleRetryJob(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if jobID == "" {
		http.Error(w, "missing jobId", http.StatusBadRequest)
		return
	}

	if s.db == nil {
		http.Error(w, "database unavailable", http.StatusServiceUnavailable)
		return
	}

	job, tasks, err := s.db.GetJobWithTasks(r.Context(), jobID)
	if err != nil {
		http.Error(w, fmt.Sprintf("job not found: %v", err), http.StatusNotFound)
		return
	}

	var requeuedIDs []string
	for _, task := range tasks {
		if task.Status != models.StatusCompleted {
			if resetErr := s.db.ResetTask(r.Context(), task.ID); resetErr != nil {
				log.Printf("[API] Failed to reset task %s: %v", task.ID, resetErr)
				continue
			}

			outKey := ""
			if task.OutputKey != nil {
				outKey = *task.OutputKey
			}
			dur := 60.0
			if job.DurationS != nil {
				dur = *job.DurationS
			}

			if s.events != nil {
				queuedEvent := models.MediaTasksQueuedEvent{
					JobID:     jobID,
					TaskID:    task.ID,
					TaskType:  task.Type,
					SourceKey: job.SourceKey,
					OutputKey: outKey,
					DurationS: dur,
					Priority:  2, // Elevated priority on retry
					Timestamp: time.Now().UTC(),
				}
				_ = s.events.PublishTaskQueued(r.Context(), queuedEvent)
			}
			requeuedIDs = append(requeuedIDs, task.ID)
		}
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(map[string]interface{}{
		"status":        "re-queued",
		"jobId":         jobID,
		"requeuedTasks": requeuedIDs,
	})
}
