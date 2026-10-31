package transcoder

import (
	"testing"
)

func TestParseStderrLine(t *testing.T) {
	tests := []struct {
		name          string
		line          string
		expectSuccess bool
		expectedTime  float64
		expectedFPS   float64
		expectedFrame int64
	}{
		{
			name:          "Standard FFmpeg progress line",
			line:          "frame=  240 fps= 24.5 q=28.0 size=    1024kB time=00:01:30.50 bitrate= 838.9kbits/s speed=1.2x",
			expectSuccess: true,
			expectedTime:  90.5, // 1m 30.5s = 90.5s
			expectedFPS:   24.5,
			expectedFrame: 240,
		},
		{
			name:          "Initial transcode line with leading spaces",
			line:          "frame=   12 fps=0.0 q=0.0 size=       0kB time=00:00:00.50 bitrate=   0.0kbits/s speed=N/A",
			expectSuccess: true,
			expectedTime:  0.5,
			expectedFPS:   0.0,
			expectedFrame: 12,
		},
		{
			name:          "Non-progress banner text",
			line:          "ffmpeg version 6.1 Copyright (c) 2000-2023 the FFmpeg developers",
			expectSuccess: false,
		},
		{
			name:          "Metadata warning text",
			line:          "[mp4 @ 0x55d7f1e] Using non-standard frame rate",
			expectSuccess: false,
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			prog, ok := ParseStderrLine(tt.line)
			if ok != tt.expectSuccess {
				t.Fatalf("ParseStderrLine() success = %v, expected %v", ok, tt.expectSuccess)
			}

			if tt.expectSuccess {
				if prog.TimeSec != tt.expectedTime {
					t.Errorf("expected TimeSec = %v, got %v", tt.expectedTime, prog.TimeSec)
				}
				if prog.FPS != tt.expectedFPS {
					t.Errorf("expected FPS = %v, got %v", tt.expectedFPS, prog.FPS)
				}
				if prog.Frame != tt.expectedFrame {
					t.Errorf("expected Frame = %v, got %v", tt.expectedFrame, prog.Frame)
				}
			}
		})
	}
}

func TestProfilesIntegrity(t *testing.T) {
	expectedTiers := []string{"transcode_1080p", "transcode_720p", "transcode_480p", "transcode_360p"}

	for _, tier := range expectedTiers {
		profile, exists := Profiles[tier]
		if !exists {
			t.Errorf("Profile for %s missing", tier)
		}
		if profile.Width <= 0 || profile.Height <= 0 {
			t.Errorf("Profile %s has invalid dimensions: %dx%d", tier, profile.Width, profile.Height)
		}
		if profile.VideoBitrate == "" || profile.AudioBitrate == "" {
			t.Errorf("Profile %s missing bitrate configuration", tier)
		}
	}
}
