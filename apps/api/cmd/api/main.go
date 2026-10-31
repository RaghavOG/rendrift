package main

import (
	"fmt"
	"log"
	"net/http"

	"github.com/raghav/rendrift/apps/api/internal/config"
)

func main() {
	cfg := config.Load()

	mux := http.NewServeMux()

	// Health check endpoint
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusOK)
		fmt.Fprintf(w, `{"status":"ok","service":"api"}`)
	})

	// Upload handler stub (streams directly to MinIO using io.Copy)
	mux.HandleFunc("POST /api/v1/upload", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		w.WriteHeader(http.StatusNotImplemented)
		fmt.Fprintf(w, `{"message":"Upload endpoint stub - implemented in Phase 3"}`)
	})

	// Server-Sent Events (SSE) progress endpoint stub
	mux.HandleFunc("GET /api/v1/jobs/{jobId}/progress", func(w http.ResponseWriter, r *http.Request) {
		jobID := r.PathValue("jobId")
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-cache")
		w.Header().Set("Connection", "keep-alive")
		fmt.Fprintf(w, "event: ping\ndata: {\"jobId\":\"%s\"}\n\n", jobID)
	})

	serverAddr := fmt.Sprintf(":%s", cfg.Port)
	log.Printf("[Rendrift API] Listening on %s (env: %s)...", serverAddr, cfg.Env)

	if err := http.ListenAndServe(serverAddr, mux); err != nil && err != http.ErrServerClosed {
		log.Fatalf("Server failed to start: %v", err)
	}
}
