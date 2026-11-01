package transcoder

import (
	"bufio"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"os/exec"
	"regexp"
	"strconv"
	"strings"
	"time"
)

// TranscodeProfile holds encoding parameters for an adaptive resolution tier.
type TranscodeProfile struct {
	Name       string
	Width      int
	Height     int
	VideoBitrate string
	AudioBitrate string
	MaxRate      string
	BufSize      string
}

// Predefined profiles matching production adaptive bitrate standards
var Profiles = map[string]TranscodeProfile{
	"transcode_1080p": {
		Name:         "1080p",
		Width:        1920,
		Height:       1080,
		VideoBitrate: "5000k",
		AudioBitrate: "192k",
		MaxRate:      "5350k",
		BufSize:      "7500k",
	},
	"transcode_720p": {
		Name:         "720p",
		Width:        1280,
		Height:       720,
		VideoBitrate: "2800k",
		AudioBitrate: "128k",
		MaxRate:      "2996k",
		BufSize:      "4200k",
	},
	"transcode_480p": {
		Name:         "480p",
		Width:        854,
		Height:       480,
		VideoBitrate: "1400k",
		AudioBitrate: "96k",
		MaxRate:      "1498k",
		BufSize:      "2100k",
	},
	"transcode_360p": {
		Name:         "360p",
		Width:        640,
		Height:       360,
		VideoBitrate: "800k",
		AudioBitrate: "64k",
		MaxRate:      "856k",
		BufSize:      "1200k",
	},
}

// MediaMetadata represents video stream properties parsed via ffprobe.
type MediaMetadata struct {
	DurationS float64 `json:"durationS"`
	Width     int     `json:"width"`
	Height    int     `json:"height"`
	Codec     string  `json:"codec"`
	Bitrate   int64   `json:"bitrate"`
}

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

	if match := timeRegex.FindStringSubmatch(line); len(match) == 4 {
		hours, _ := strconv.ParseFloat(match[1], 64)
		mins, _ := strconv.ParseFloat(match[2], 64)
		secs, _ := strconv.ParseFloat(match[3], 64)
		prog.TimeSec = (hours * 3600) + (mins * 60) + secs
	}

	if match := fpsRegex.FindStringSubmatch(line); len(match) == 2 {
		prog.FPS, _ = strconv.ParseFloat(match[1], 64)
	}

	if match := frameRegex.FindStringSubmatch(line); len(match) == 2 {
		prog.Frame, _ = strconv.ParseInt(match[1], 10, 64)
	}

	return prog, true
}

// ProgressCallback function signature
type ProgressCallback func(pct int, fps float64, timeSec float64)

// StreamTranscode executes FFmpeg streaming directly from inputSource (HTTP URL, file path, or pipe:0) to destWriter.
// The raw media is never loaded into memory.
func StreamTranscode(
	ctx context.Context,
	profile TranscodeProfile,
	inputSource string,
	sourceReader io.Reader,
	destWriter io.Writer,
	totalDurationS float64,
	onProgress ProgressCallback,
) error {
	scaleFilter := fmt.Sprintf("scale=%d:%d:force_original_aspect_ratio=decrease,pad=%d:%d:(ow-iw)/2:(oh-ih)/2",
		profile.Width, profile.Height, profile.Width, profile.Height)

	input := inputSource
	if input == "" {
		input = "pipe:0"
	}

	// FFmpeg streaming flags:
	// -movflags frag_keyframe+empty_moov+default_base_moof allows streaming fragmented MP4 directly to stdout
	args := []string{
		"-i", input,
		"-vf", scaleFilter,
		"-c:v", "libx264",
		"-preset", "veryfast",
		"-b:v", profile.VideoBitrate,
		"-maxrate", profile.MaxRate,
		"-bufsize", profile.BufSize,
		"-c:a", "aac",
		"-b:a", profile.AudioBitrate,
		"-f", "mp4",
		"-movflags", "frag_keyframe+empty_moov+default_base_moof",
		"pipe:1",
	}

	cmd := exec.CommandContext(ctx, "ffmpeg", args...)

	var stdinPipe io.WriteCloser
	if input == "pipe:0" && sourceReader != nil {
		var err error
		stdinPipe, err = cmd.StdinPipe()
		if err != nil {
			return fmt.Errorf("failed to open ffmpeg stdin pipe: %w", err)
		}
	}

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return fmt.Errorf("failed to open ffmpeg stdout pipe: %w", err)
	}

	stderrPipe, err := cmd.StderrPipe()
	if err != nil {
		return fmt.Errorf("failed to open ffmpeg stderr pipe: %w", err)
	}

	if err := cmd.Start(); err != nil {
		return fmt.Errorf("failed to start ffmpeg: %w", err)
	}

	errChan := make(chan error, 3)
	expectedRoutines := 2

	// 1. Pipe input stream -> FFmpeg stdin in goroutine (if using pipe:0)
	if stdinPipe != nil && sourceReader != nil {
		expectedRoutines = 3
		go func() {
			defer stdinPipe.Close()
			_, err := io.Copy(stdinPipe, sourceReader)
			if err != nil && !strings.Contains(err.Error(), "closed pipe") {
				errChan <- fmt.Errorf("stdin pipe error: %w", err)
				return
			}
			errChan <- nil
		}()
	}

	// 2. Pipe FFmpeg stdout -> output stream in goroutine
	go func() {
		_, err := io.Copy(destWriter, stdoutPipe)
		if err != nil && !strings.Contains(err.Error(), "closed pipe") {
			errChan <- fmt.Errorf("stdout pipe error: %w", err)
			return
		}
		errChan <- nil
	}()

	var lastStderrLines []string

	// 3. Parse FFmpeg stderr in goroutine for live progress updates
	go func() {
		scanner := bufio.NewScanner(stderrPipe)
		lastReport := time.Now()

		for scanner.Scan() {
			line := scanner.Text()
			if prog, ok := ParseStderrLine(line); ok {
				if time.Since(lastReport) >= 2*time.Second && onProgress != nil {
					pct := 0
					if totalDurationS > 0 {
						pct = int((prog.TimeSec / totalDurationS) * 100)
						if pct > 99 {
							pct = 99
						}
					}
					onProgress(pct, prog.FPS, prog.TimeSec)
					lastReport = time.Now()
				}
			} else if strings.TrimSpace(line) != "" {
				lastStderrLines = append(lastStderrLines, line)
				if len(lastStderrLines) > 10 {
					lastStderrLines = lastStderrLines[1:]
				}
			}
		}
		errChan <- nil
	}()

	// Wait for I/O routines to complete
	for i := 0; i < expectedRoutines; i++ {
		if streamErr := <-errChan; streamErr != nil {
			log.Printf("[Transcoder] Stream warning: %v", streamErr)
		}
	}

	// Wait for FFmpeg process termination
	if err := cmd.Wait(); err != nil {
		return fmt.Errorf("ffmpeg process exited with error: %w (last stderr: %s)", err, strings.Join(lastStderrLines, " || "))
	}

	if onProgress != nil {
		onProgress(100, 0, totalDurationS)
	}

	return nil
}

// ProbeMetadata runs ffprobe on a file path or URL to extract duration, resolution, and codec.
func ProbeMetadata(ctx context.Context, target string) (*MediaMetadata, error) {
	args := []string{
		"-v", "error",
		"-show_entries", "format=duration,bit_rate:stream=codec_name,width,height",
		"-of", "json",
		target,
	}

	cmd := exec.CommandContext(ctx, "ffprobe", args...)
	out, err := cmd.Output()
	if err != nil {
		return nil, fmt.Errorf("ffprobe failed: %w", err)
	}

	var probeData struct {
		Streams []struct {
			CodecName string `json:"codec_name"`
			Width     int    `json:"width"`
			Height    int    `json:"height"`
		} `json:"streams"`
		Format struct {
			Duration string `json:"duration"`
			BitRate  string `json:"bit_rate"`
		} `json:"format"`
	}

	if err := json.Unmarshal(out, &probeData); err != nil {
		return nil, fmt.Errorf("failed to parse ffprobe json: %w", err)
	}

	meta := &MediaMetadata{}
	if len(probeData.Streams) > 0 {
		meta.Codec = probeData.Streams[0].CodecName
		meta.Width = probeData.Streams[0].Width
		meta.Height = probeData.Streams[0].Height
	}

	if probeData.Format.Duration != "" {
		meta.DurationS, _ = strconv.ParseFloat(probeData.Format.Duration, 64)
	}
	if probeData.Format.BitRate != "" {
		meta.Bitrate, _ = strconv.ParseInt(probeData.Format.BitRate, 10, 64)
	}

	return meta, nil
}
