package transcoder

import (
	"bufio"
	"context"
	"io"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// FFmpegProgress contains metrics parsed from FFmpeg's stderr stream.
type FFmpegProgress struct {
	Frame   int64
	FPS     float64
	TimeSec float64
	Speed   float64
}

var (
	timeRegex  = regexp.MustCompile(`time=(\d{2}):(\d{2}):(\d{2}\.\d+)`)
	fpsRegex   = regexp.MustCompile(`fps=\s*(\d+(?:\.\d+)?)`)
	frameRegex = regexp.MustCompile(`frame=\s*(\d+)`)
)

// ParseStderrLine extracts frame, fps, and duration elapsed from a single stderr output line.
func ParseStderrLine(line string) (*FFmpegProgress, bool) {
	if !strings.Contains(line, "time=") {
		return nil, false
	}

	prog := &FFmpegProgress{}

	// Parse elapsed time (HH:MM:SS.ss)
	if match := timeRegex.FindStringSubmatch(line); len(match) == 4 {
		hours, _ := strconv.ParseFloat(match[1], 64)
		mins, _ := strconv.ParseFloat(match[2], 64)
		secs, _ := strconv.ParseFloat(match[3], 64)
		prog.TimeSec = (hours * 3600) + (mins * 60) + secs
	}

	// Parse FPS
	if match := fpsRegex.FindStringSubmatch(line); len(match) == 2 {
		prog.FPS, _ = strconv.ParseFloat(match[1], 64)
	}

	// Parse frame count
	if match := frameRegex.FindStringSubmatch(line); len(match) == 2 {
		prog.Frame, _ = strconv.ParseInt(match[1], 10, 64)
	}

	return prog, true
}

// StreamStderrProgress consumes an FFmpeg stderr reader in a goroutine and emits parsed progress.
func StreamStderrProgress(ctx context.Context, stderr io.Reader, progressChan chan<- FFmpegProgress) {
	scanner := bufio.NewScanner(stderr)
	for scanner.Scan() {
		select {
		case <-ctx.Done():
			return
		default:
			line := scanner.Text()
			if prog, ok := ParseStderrLine(line); ok {
				select {
				case progressChan <- *prog:
				case <-time.After(50 * time.Millisecond):
					// Don't block if reader is busy
				}
			}
		}
	}
}
