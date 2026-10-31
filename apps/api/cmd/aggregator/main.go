package main

import (
	"log"

	"github.com/raghav/rendrift/apps/api/internal/config"
)

func main() {
	cfg := config.Load()
	log.Printf("[Rendrift Aggregator] Initializing Progress Aggregator (Kafka: %s, Redis: %s)...", cfg.KafkaBrokers, cfg.RedisURL)
	// Consumes media.tasks.progress, updates Redis hash job:progress:{jobId}, and publishes to SSE pub/sub channel.
}
