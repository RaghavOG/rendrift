package queue

import (
	"context"
	"fmt"
	"log"
	"time"

	"github.com/redis/go-redis/v9"
)

const (
	HeartbeatInterval = 15 * time.Second
	HeartbeatTTL      = 30 * time.Second
	HeartbeatKeyPrefix = "worker:heartbeat:"
)

// HeartbeatManager handles worker liveliness signaling and crash detection.
type HeartbeatManager struct {
	rdb      *redis.Client
	workerID string
}

// NewHeartbeatManager creates a new heartbeat signaling client for a worker.
func NewHeartbeatManager(rdb *redis.Client, workerID string) *HeartbeatManager {
	return &HeartbeatManager{
		rdb:      rdb,
		workerID: workerID,
	}
}

// Start begins a background goroutine refreshing the worker's heartbeat key every 15s.
func (h *HeartbeatManager) Start(ctx context.Context) {
	if h.rdb == nil {
		log.Println("[Heartbeat] Redis not configured; heartbeat disabled.")
		return
	}

	key := fmt.Sprintf("%s%s", HeartbeatKeyPrefix, h.workerID)
	ticker := time.NewTicker(HeartbeatInterval)

	// Send initial pulse immediately
	_ = h.rdb.Set(ctx, key, time.Now().UTC().Format(time.RFC3339), HeartbeatTTL).Err()

	go func() {
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				// Worker shutting down cleanly: delete heartbeat key
				h.rdb.Del(context.Background(), key)
				return
			case <-ticker.C:
				err := h.rdb.Set(ctx, key, time.Now().UTC().Format(time.RFC3339), HeartbeatTTL).Err()
				if err != nil {
					log.Printf("[Heartbeat] Warning: failed to refresh heartbeat for %s: %v", h.workerID, err)
				}
			}
		}
	}()

	log.Printf("[Heartbeat] Heartbeat started for %s (TTL: %v, Interval: %v)", h.workerID, HeartbeatTTL, HeartbeatInterval)
}

// IsWorkerAlive checks if a worker's heartbeat key is still active in Redis.
func IsWorkerAlive(ctx context.Context, rdb *redis.Client, workerID string) bool {
	if rdb == nil {
		return true
	}
	key := fmt.Sprintf("%s%s", HeartbeatKeyPrefix, workerID)
	exists, err := rdb.Exists(ctx, key).Result()
	if err != nil {
		return false
	}
	return exists > 0
}
