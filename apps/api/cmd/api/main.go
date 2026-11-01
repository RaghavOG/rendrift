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
	"github.com/raghav/rendrift/apps/api/internal/auth"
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

	// Authentication Endpoints
	mux.HandleFunc("POST /api/v1/auth/register", srv.handleRegister)
	mux.HandleFunc("POST /api/v1/auth/login", srv.handleLogin)
	mux.HandleFunc("GET /api/v1/auth/me", srv.handleGetMe)

	// Public Video Showcase Endpoints
	mux.HandleFunc("GET /api/v1/videos", srv.handleListPublicVideos)
	mux.HandleFunc("GET /api/v1/videos/{jobId}", srv.handleGetPublicVideo)

	// Zero-Buffer Media Streaming & Range Endpoint
	mux.HandleFunc("GET /api/v1/stream/{path...}", srv.handleStreamMedia)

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

// respondJSON writes a JSON response with status code.
func respondJSON(w http.ResponseWriter, status int, data interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(data)
}

// respondError writes a structured JSON error.
func respondError(w http.ResponseWriter, status int, message string) {
	respondJSON(w, status, map[string]string{"error": message})
}

// extractToken retrieves JWT token from Authorization header, cookie, or query param.
func extractToken(r *http.Request) string {
	if authHeader := r.Header.Get("Authorization"); strings.HasPrefix(authHeader, "Bearer ") {
		return strings.TrimPrefix(authHeader, "Bearer ")
	}
	if cookie, err := r.Cookie("rendrift_token"); err == nil && cookie.Value != "" {
		return cookie.Value
	}
	if tokenParam := r.URL.Query().Get("token"); tokenParam != "" {
		return tokenParam
	}
	return ""
}

// corsMiddleware allows Next.js frontend communication and media streaming
func (s *Server) corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == "" {
			origin = "*"
		}
		w.Header().Set("Access-Control-Allow-Origin", origin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Workspace-ID, Range")
		w.Header().Set("Access-Control-Expose-Headers", "Content-Range, Content-Length, Accept-Ranges")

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
	// Parse optional user authentication (header, cookie, or query param)
	var userID *string
	if tokenStr := extractToken(r); tokenStr != "" {
		if claims, err := auth.ValidateToken(tokenStr); err == nil {
			userID = &claims.UserID
		}
	}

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

	title := strings.TrimSpace(r.URL.Query().Get("title"))
	isPublic := true
	if pubParam := r.URL.Query().Get("isPublic"); pubParam == "false" || pubParam == "0" {
		isPublic = false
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

		if part.FormName() == "title" {
			if b, err := io.ReadAll(part); err == nil && len(b) > 0 {
				title = strings.TrimSpace(string(b))
			}
			continue
		}
		if part.FormName() == "isPublic" {
			if b, err := io.ReadAll(part); err == nil {
				val := strings.TrimSpace(string(b))
				isPublic = val != "false" && val != "0"
			}
			continue
		}

		// Look for the file upload field
		if part.FormName() == "file" || part.FileName() != "" {
			filename = part.FileName()
			cleanName := filepath.Base(filename)
			sourceKey = fmt.Sprintf("uploads/raw/%s/%s", jobID, cleanName)

			if title == "" {
				ext := filepath.Ext(cleanName)
				title = strings.TrimSuffix(cleanName, ext)
			}

			log.Printf("[Ingest] Streaming upload start: Job %s -> MinIO key %s (Title: %s, User: %v)", jobID, sourceKey, title, userID)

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

	if title == "" {
		title = "Untitled Video Stream"
	}

	// 2. Persist durable job record in Postgres
	job := &models.Job{
		ID:          jobID,
		WorkspaceID: workspaceID,
		UserID:      userID,
		Title:       title,
		IsPublic:    isPublic,
		Views:       0,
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
		"title":       title,
		"isPublic":    isPublic,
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

type RegisterRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
	Name     string `json:"name"`
}

type LoginRequest struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var req RegisterRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if req.Email == "" || !strings.Contains(req.Email, "@") {
		respondError(w, http.StatusBadRequest, "valid email address required")
		return
	}
	if len(req.Password) < 6 {
		respondError(w, http.StatusBadRequest, "password must be at least 6 characters")
		return
	}
	if req.Name == "" {
		req.Name = strings.Split(req.Email, "@")[0]
	}

	hash, err := auth.HashPassword(req.Password)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "failed to hash password")
		return
	}

	user := &models.User{
		ID:           uuid.New().String(),
		Email:        req.Email,
		PasswordHash: hash,
		Name:         req.Name,
		Role:         "creator",
		AvatarURL:    fmt.Sprintf("https://api.dicebear.com/7.x/initials/svg?seed=%s", req.Name),
		CreatedAt:    time.Now().UTC(),
		UpdatedAt:    time.Now().UTC(),
	}

	if s.db != nil {
		if err := s.db.CreateUser(r.Context(), user); err != nil {
			log.Printf("[Auth] Register error: %v", err)
			respondError(w, http.StatusConflict, "account with this email already exists")
			return
		}
	}

	token, err := auth.GenerateToken(user.ID, user.Email, user.Role)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "failed to issue authentication token")
		return
	}

	// Set cookie for browser sessions & SSR middleware
	http.SetCookie(w, &http.Cookie{
		Name:     "rendrift_token",
		Value:    token,
		Path:     "/",
		MaxAge:   7 * 24 * 3600,
		SameSite: http.SameSiteLaxMode,
		HttpOnly: false,
	})

	respondJSON(w, http.StatusCreated, map[string]interface{}{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var req LoginRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		respondError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	req.Email = strings.TrimSpace(strings.ToLower(req.Email))
	if req.Email == "" || req.Password == "" {
		respondError(w, http.StatusBadRequest, "email and password are required")
		return
	}

	if s.db == nil {
		respondError(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	user, err := s.db.GetUserByEmail(r.Context(), req.Email)
	if err != nil {
		log.Printf("[Auth] Login GetUserByEmail error for %s: %v", req.Email, err)
		respondError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	if !auth.CheckPassword(user.PasswordHash, req.Password) {
		log.Printf("[Auth] CheckPassword failed for user %s", req.Email)
		respondError(w, http.StatusUnauthorized, "invalid email or password")
		return
	}

	token, err := auth.GenerateToken(user.ID, user.Email, user.Role)
	if err != nil {
		respondError(w, http.StatusInternalServerError, "failed to issue authentication token")
		return
	}

	// Set cookie for browser sessions & SSR middleware
	http.SetCookie(w, &http.Cookie{
		Name:     "rendrift_token",
		Value:    token,
		Path:     "/",
		MaxAge:   7 * 24 * 3600,
		SameSite: http.SameSiteLaxMode,
		HttpOnly: false,
	})

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"token": token,
		"user":  user,
	})
}

func (s *Server) handleGetMe(w http.ResponseWriter, r *http.Request) {
	tokenStr := extractToken(r)
	if tokenStr == "" {
		respondError(w, http.StatusUnauthorized, "missing or invalid authorization token")
		return
	}

	claims, err := auth.ValidateToken(tokenStr)
	if err != nil {
		respondError(w, http.StatusUnauthorized, "invalid or expired token")
		return
	}

	if s.db == nil {
		respondError(w, http.StatusServiceUnavailable, "database unavailable")
		return
	}

	user, err := s.db.GetUserByID(r.Context(), claims.UserID)
	if err != nil {
		respondError(w, http.StatusNotFound, "user profile not found")
		return
	}

	respondJSON(w, http.StatusOK, map[string]interface{}{
		"user": user,
	})
}

func (s *Server) handleListPublicVideos(w http.ResponseWriter, r *http.Request) {
	limit := 50
	if lStr := r.URL.Query().Get("limit"); lStr != "" {
		if lVal, err := strconv.Atoi(lStr); err == nil && lVal > 0 {
			limit = lVal
		}
	}

	var videos []models.PublicVideo
	if s.db != nil {
		var err error
		videos, err = s.db.ListPublicVideos(r.Context(), limit)
		if err != nil {
			log.Printf("[API] List public videos error: %v", err)
		}
	}

	if videos == nil {
		videos = []models.PublicVideo{}
	}

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(videos)
}

func (s *Server) handleGetPublicVideo(w http.ResponseWriter, r *http.Request) {
	jobID := r.PathValue("jobId")
	if jobID == "" {
		http.Error(w, "missing jobId", http.StatusBadRequest)
		return
	}

	if s.db == nil {
		http.Error(w, "database unavailable", http.StatusServiceUnavailable)
		return
	}

	video, err := s.db.GetPublicVideo(r.Context(), jobID)
	if err != nil {
		http.Error(w, fmt.Sprintf("video not found: %v", err), http.StatusNotFound)
		return
	}

	// Increment view count asynchronously
	go func(id string) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 3*time.Second)
		defer cancel()
		_ = s.db.IncrementVideoViews(bgCtx, id)
	}(jobID)

	w.Header().Set("Content-Type", "application/json")
	_ = json.NewEncoder(w).Encode(video)
}

// handleStreamMedia proxies video playlists, fMP4 segments, and thumbnails from MinIO
// with zero buffering in RAM and full HTTP Range support.
func (s *Server) handleStreamMedia(w http.ResponseWriter, r *http.Request) {
	subpath := r.PathValue("path")
	if subpath == "" {
		http.Error(w, "missing media path", http.StatusBadRequest)
		return
	}

	// Construct MinIO key under media/
	objectKey := fmt.Sprintf("media/%s", subpath)
	rangeHeader := r.Header.Get("Range")

	obj, err := s.storage.GetObjectStream(r.Context(), s.cfg.MinioBucket, objectKey, rangeHeader)
	if err != nil {
		http.Error(w, fmt.Sprintf("media stream error: %v", err), http.StatusNotFound)
		return
	}
	defer obj.Body.Close()

	// Detect content type
	contentType := obj.ContentType
	if strings.HasSuffix(subpath, ".m3u8") {
		contentType = "application/vnd.apple.mpegurl"
	} else if strings.HasSuffix(subpath, ".mp4") {
		contentType = "video/mp4"
	} else if strings.HasSuffix(subpath, ".jpg") || strings.HasSuffix(subpath, ".jpeg") {
		contentType = "image/jpeg"
	} else if strings.HasSuffix(subpath, ".png") {
		contentType = "image/png"
	}

	w.Header().Set("Content-Type", contentType)
	w.Header().Set("Accept-Ranges", "bytes")
	if strings.HasSuffix(subpath, ".m3u8") {
		w.Header().Set("Cache-Control", "no-cache, no-store, must-revalidate")
	} else {
		w.Header().Set("Cache-Control", "public, max-age=86400")
	}

	if obj.ContentLength > 0 {
		w.Header().Set("Content-Length", strconv.FormatInt(obj.ContentLength, 10))
	}
	if obj.ContentRange != "" {
		w.Header().Set("Content-Range", obj.ContentRange)
	}
	if obj.ETag != "" {
		w.Header().Set("ETag", obj.ETag)
	}

	if obj.StatusCode == http.StatusPartialContent {
		w.WriteHeader(http.StatusPartialContent)
	} else {
		w.WriteHeader(http.StatusOK)
	}

	// Invariant Rule #1: Stream directly to ResponseWriter without RAM buffering
	_, _ = io.Copy(w, obj.Body)
}
