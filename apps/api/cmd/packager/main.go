package main

import (
	"log"

	"github.com/raghav/rendrift/apps/api/internal/config"
)

func main() {
	cfg := config.Load()
	log.Printf("[Rendrift Packager] Initializing HLS Packager (Kafka: %s, MinIO: %s)...", cfg.KafkaBrokers, cfg.MinioEndpoint)
	// Fan-in step: Listens for media.tasks.completed, checks if all transcode tiers are ready, generates master.m3u8 and ts chunks.
}
