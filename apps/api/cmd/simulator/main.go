package main

import (
	"flag"
	"log"
	"math/rand"
	"time"

	"github.com/google/uuid"
	"github.com/raghav/rendrift/apps/api/internal/models"
)

func main() {
	apiURL := flag.String("api", "http://localhost:8080", "Rendrift API base URL")
	workspaceID := flag.String("workspace", "00000000-0000-0000-0000-000000000001", "Workspace UUID")
	durationSec := flag.Int("duration", 8, "Simulated pipeline duration in seconds")
	flag.Parse()

	log.Println("==================================================")
	log.Println(" Rendrift Media Pipeline End-to-End Simulator")
	log.Println("==================================================")
	log.Printf("[Simulator] Target API: %s (Simulated duration: %ds)\n", *apiURL, *durationSec)

	// Step 1: Ingest Simulation (Initiate mock upload)
	jobID := uuid.New().String()
	log.Printf("[Simulator] 1. Generating mock media ingest for Job: %s", jobID)

	taskTypes := []string{
		models.TaskTranscode1080p,
		models.TaskTranscode720p,
		models.TaskTranscode480p,
		models.TaskTranscode360p,
		models.TaskThumbnail,
		models.TaskHLSPackage,
	}

	taskIDs := make(map[string]string)
	for _, tt := range taskTypes {
		taskIDs[tt] = uuid.New().String()
	}

	log.Println("[Simulator] 2. Decomposing 6-node DAG:")
	for _, tt := range taskTypes {
		log.Printf("    ├── Task [%-16s]: %s", tt, taskIDs[tt])
	}

	// Step 2: Simulate Parallel Progress Ticks
	log.Println("[Simulator] 3. Streaming parallel transcode and thumbnail progress...")

	ticker := time.NewTicker(time.Duration(*durationSec*100) * time.Millisecond)
	defer ticker.Stop()

	progress := map[string]int{
		models.TaskTranscode1080p: 0,
		models.TaskTranscode720p:  0,
		models.TaskTranscode480p:  0,
		models.TaskTranscode360p:  0,
		models.TaskThumbnail:     0,
		models.TaskHLSPackage:     0,
	}

	done := false
	stepCount := 0

	for !done {
		select {
		case <-ticker.C:
			stepCount++

			// 360p and 480p finish faster than 1080p
			progress[models.TaskTranscode360p] = minVal(100, progress[models.TaskTranscode360p]+rand.Intn(25)+15)
			progress[models.TaskTranscode480p] = minVal(100, progress[models.TaskTranscode480p]+rand.Intn(20)+12)
			progress[models.TaskTranscode720p] = minVal(100, progress[models.TaskTranscode720p]+rand.Intn(18)+10)
			progress[models.TaskTranscode1080p] = minVal(100, progress[models.TaskTranscode1080p]+rand.Intn(15)+8)
			progress[models.TaskThumbnail] = minVal(100, progress[models.TaskThumbnail]+rand.Intn(30)+15)

			// All transcode tasks must be 100 before packager starts
			allTranscodesDone := progress[models.TaskTranscode1080p] == 100 &&
				progress[models.TaskTranscode720p] == 100 &&
				progress[models.TaskTranscode480p] == 100 &&
				progress[models.TaskTranscode360p] == 100

			if allTranscodesDone {
				progress[models.TaskHLSPackage] = minVal(100, progress[models.TaskHLSPackage]+35)
			}

			log.Printf("[Simulator Tick %2d] 1080p: %3d%% | 720p: %3d%% | 480p: %3d%% | 360p: %3d%% | Thumb: %3d%% | HLS: %3d%%",
				stepCount,
				progress[models.TaskTranscode1080p],
				progress[models.TaskTranscode720p],
				progress[models.TaskTranscode480p],
				progress[models.TaskTranscode360p],
				progress[models.TaskThumbnail],
				progress[models.TaskHLSPackage],
			)

			if allTranscodesDone && progress[models.TaskHLSPackage] == 100 && progress[models.TaskThumbnail] == 100 {
				done = true
			}
		}
	}

	log.Println("[Simulator] 4. Fan-In packaging barrier reached. Master playlist generated: master.m3u8")
	log.Printf("[Simulator] 5. Job %s derived status: COMPLETED", jobID)
	log.Println("[Simulator] Simulation completed successfully.")
	_ = workspaceID
}

func minVal(a, b int) int {
	if a < b {
		return a
	}
	return b
}
