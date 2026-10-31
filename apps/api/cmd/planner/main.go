package main

import (
	"log"

	"github.com/raghav/rendrift/apps/api/internal/config"
)

func main() {
	cfg := config.Load()
	log.Printf("[Rendrift Planner] Initializing Job Planner (Kafka Brokers: %s)...", cfg.KafkaBrokers)
	// Consumes media.jobs.created, inspects metadata with ffprobe, builds DAG, and emits tasks to media.tasks.queued.
}
