package main

import (
	"log"

	"github.com/raghav/rendrift/apps/api/internal/config"
)

func main() {
	cfg := config.Load()
	log.Printf("[Rendrift Worker] Initializing Transcode Worker (Redis: %s, MinIO: %s)...", cfg.RedisURL, cfg.MinioEndpoint)
	// Pulls tasks from BullMQ, pipes MinIO GetObject -> FFmpeg stdin -> stdout -> MinIO PutObject.
}
