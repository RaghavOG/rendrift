package main

import (
	"context"
	"encoding/json"
	"log"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/raghav/rendrift/apps/api/internal/config"
	"github.com/raghav/rendrift/apps/api/internal/events"
	"github.com/raghav/rendrift/apps/api/internal/models"
	kafka "github.com/segmentio/kafka-go"
)

func main() {
	cfg := config.Load()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	log.Println("==========================================")
	log.Println(" Rendrift Progress Aggregator Service (Go)")
	log.Println("==========================================")

	// Kafka Consumer for media.tasks.progress
	reader := kafka.NewReader(kafka.ReaderConfig{
		Brokers:  []string{cfg.KafkaBrokers},
		Topic:    events.TopicMediaTasksProgress,
		GroupID:  "rendrift-progress-aggregators",
		MinBytes: 1e3,
		MaxBytes: 10e6,
	})
	defer reader.Close()

	// Graceful shutdown
	sigChan := make(chan os.Signal, 1)
	signal.Notify(sigChan, os.Interrupt, syscall.SIGTERM)
	go func() {
		<-sigChan
		log.Println("[Aggregator] Initiating graceful shutdown...")
		cancel()
		reader.Close()
	}()

	log.Printf("[Aggregator] Consuming progress stream from %s...", events.TopicMediaTasksProgress)

	for {
		msg, err := reader.ReadMessage(ctx)
		if err != nil {
			if ctx.Err() != nil {
				break
			}
			log.Printf("[Aggregator] Read error: %v", err)
			time.Sleep(1 * time.Second)
			continue
		}

		var event models.MediaTasksProgressEvent
		if err := json.Unmarshal(msg.Value, &event); err != nil {
			log.Printf("[Aggregator] Invalid JSON payload: %v", err)
			continue
		}

		// Log live aggregated progress metrics
		log.Printf("[Aggregator] Progress Update -> Job %s | Task %s (%s): %d%% @ %.1f fps",
			event.JobID, event.TaskID, event.TaskType, event.Pct, event.FPS)
	}
}
