package models

import (
	"testing"
)

func TestDeriveJobStatus(t *testing.T) {
	tests := []struct {
		name        string
		tasks       []Task
		maxAttempts int
		expected    string
	}{
		{
			name:        "Empty tasks list defaults to pending",
			tasks:       []Task{},
			maxAttempts: 3,
			expected:    StatusPending,
		},
		{
			name: "All tasks completed yields completed",
			tasks: []Task{
				{Type: TaskTranscode1080p, Status: StatusCompleted},
				{Type: TaskTranscode720p, Status: StatusCompleted},
				{Type: TaskThumbnail, Status: StatusCompleted},
				{Type: TaskHLSPackage, Status: StatusCompleted},
			},
			maxAttempts: 3,
			expected:    StatusCompleted,
		},
		{
			name: "Any task processing yields processing",
			tasks: []Task{
				{Type: TaskTranscode1080p, Status: StatusCompleted},
				{Type: TaskTranscode720p, Status: StatusProcessing},
				{Type: TaskThumbnail, Status: StatusQueued},
				{Type: TaskHLSPackage, Status: StatusPending},
			},
			maxAttempts: 3,
			expected:    StatusProcessing,
		},
		{
			name: "Task failed with retries remaining yields processing",
			tasks: []Task{
				{Type: TaskTranscode1080p, Status: StatusCompleted},
				{Type: TaskTranscode720p, Status: StatusFailed, Attempts: 1}, // 1 < 3
			},
			maxAttempts: 3,
			expected:    StatusProcessing,
		},
		{
			name: "Task failed after max attempts yields failed",
			tasks: []Task{
				{Type: TaskTranscode1080p, Status: StatusCompleted},
				{Type: TaskTranscode720p, Status: StatusFailed, Attempts: 3}, // 3 >= 3
			},
			maxAttempts: 3,
			expected:    StatusFailed,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			actual := DeriveJobStatus(tt.tasks, tt.maxAttempts)
			if actual != tt.expected {
				t.Errorf("DeriveJobStatus() = %v, expected %v", actual, tt.expected)
			}
		})
	}
}
