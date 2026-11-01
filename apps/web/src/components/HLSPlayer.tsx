'use client';

import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Maximize,
  Settings,
  Check,
  Film,
  RotateCcw,
  Repeat,
} from 'lucide-react';

interface HLSPlayerProps {
  src: string; // URL to master.m3u8
  poster?: string; // Auto-generated thumbnail URL
  title?: string;
  authorName?: string;
  views?: number;
}

export function HLSPlayer({ src, poster, title, authorName, views }: HLSPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [isLooping, setIsLooping] = useState<boolean>(false);
  const [isEnded, setIsEnded] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);
  const [levels, setLevels] = useState<{ id: number; height: number; bitrate: number }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1); // -1 = Auto
  const [showQualityMenu, setShowQualityMenu] = useState<boolean>(false);
  const [currentBitrate, setCurrentBitrate] = useState<number>(0);

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  const resolvedSrc = src
    ? src.startsWith('http')
      ? src
      : `${apiBase}${src}`
    : '';
  const resolvedPoster = poster
    ? poster.startsWith('http')
      ? poster
      : `${apiBase}${poster}`
    : undefined;

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !resolvedSrc) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        capLevelToPlayerSize: true,
        autoStartLoad: true,
      });
      hlsRef.current = hls;

      hls.loadSource(resolvedSrc);
      hls.attachMedia(video);

      hls.on(Hls.Events.MANIFEST_PARSED, (_, data) => {
        const availableLevels = data.levels.map((lvl, index) => ({
          id: index,
          height: lvl.height,
          bitrate: Math.round(lvl.bitrate / 1000), // in kbps
        }));
        setLevels(availableLevels);
      });

      hls.on(Hls.Events.LEVEL_SWITCHED, (_, data) => {
        if (hls.levels[data.level]) {
          setCurrentBitrate(Math.round(hls.levels[data.level].bitrate / 1000));
        }
      });

      hls.on(Hls.Events.ERROR, (_, data) => {
        if (data.fatal) {
          console.warn('HLS Fatal Error, switching to direct MP4 stream:', data.details);
          hls.destroy();
          hlsRef.current = null;
          const directMp4 = resolvedSrc.replace('master.m3u8', '1080p/index.mp4');
          if (video) {
            video.src = directMp4;
          }
        }
      });

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = resolvedSrc;
    }
  }, [resolvedSrc]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isEnded) {
      replayVideo();
      return;
    }
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
  };

  const replayVideo = () => {
    if (!videoRef.current) return;
    videoRef.current.currentTime = 0;
    setCurrentTime(0);
    setIsEnded(false);
    videoRef.current.play().then(() => {
      setIsPlaying(true);
    }).catch((err) => {
      console.warn('Playback error:', err);
    });
  };

  const skipSeconds = (sec: number) => {
    if (!videoRef.current) return;
    const newTime = Math.min(Math.max(videoRef.current.currentTime + sec, 0), duration || 1000);
    videoRef.current.currentTime = newTime;
    setCurrentTime(newTime);
    if (isEnded && sec < 0) {
      setIsEnded(false);
    }
  };

  const handleTimeUpdate = () => {
    if (videoRef.current) {
      setCurrentTime(videoRef.current.currentTime);
      if (videoRef.current.duration && !isNaN(videoRef.current.duration)) {
        setDuration(videoRef.current.duration);
      }
    }
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const time = parseFloat(e.target.value);
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
      if (isEnded) setIsEnded(false);
    }
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const toggleLoop = () => {
    if (!videoRef.current) return;
    const nextLoop = !isLooping;
    videoRef.current.loop = nextLoop;
    setIsLooping(nextLoop);
  };

  const setQuality = (levelIndex: number) => {
    if (hlsRef.current) {
      hlsRef.current.currentLevel = levelIndex;
      setCurrentLevel(levelIndex);
      setShowQualityMenu(false);
    }
  };

  const toggleFullscreen = () => {
    if (!videoRef.current) return;
    if (document.fullscreenElement) {
      document.exitFullscreen();
    } else {
      videoRef.current.requestFullscreen();
    }
  };

  const formatTime = (seconds: number) => {
    if (isNaN(seconds) || seconds < 0) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="bg-surface-card border border-hairline rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-[18px] font-semibold text-ink flex items-center gap-2">
            <Film className="w-4 h-4 text-primary" />
            Adaptive Bitrate Player
          </h2>
          <p className="text-body text-[13px] mt-0.5">
            HLS.js multi-bitrate stream delivered from MinIO S3 object storage with full replay support.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          {isLooping && (
            <span className="uppercase tracking-caption bg-surface-strong text-ink px-2 py-0.5 rounded-pill font-medium">
              Looping ON
            </span>
          )}
          {currentBitrate > 0 && (
            <span className="bg-canvas-soft border border-hairline text-ink px-2.5 py-1 rounded-md">
              Bitrate: {currentBitrate} kbps
            </span>
          )}
        </div>
      </div>

      <div className="relative aspect-video bg-ink rounded-md overflow-hidden border border-hairline group">
        <video
          ref={videoRef}
          poster={resolvedPoster}
          className="w-full h-full object-contain cursor-pointer"
          onClick={togglePlay}
          onTimeUpdate={handleTimeUpdate}
          onLoadedMetadata={handleTimeUpdate}
          onPlay={() => {
            setIsPlaying(true);
            setIsEnded(false);
          }}
          onPause={() => setIsPlaying(false)}
          onEnded={() => {
            setIsPlaying(false);
            if (!isLooping) {
              setIsEnded(true);
            }
          }}
          playsInline
        />

        {/* Center Play Button Overlay when Paused */}
        {!isPlaying && !isEnded && (
          <div
            onClick={togglePlay}
            className="absolute inset-0 flex items-center justify-center bg-ink/20 group-hover:bg-ink/30 transition-all cursor-pointer z-10"
          >
            <div className="w-12 h-12 rounded-md bg-surface-card text-ink flex items-center justify-center border border-hairline transition-transform group-hover:scale-105">
              <Play className="w-5 h-5 fill-current ml-0.5 text-primary" />
            </div>
          </div>
        )}

        {/* Video End Replay Overlay */}
        {isEnded && (
          <div className="absolute inset-0 bg-ink/80 flex flex-col items-center justify-center gap-3 z-20">
            <button
              onClick={replayVideo}
              className="px-4 py-2 rounded-md bg-primary hover:bg-primary-hover active:bg-primary-active text-white font-medium text-[13px] flex items-center gap-2 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Replay Video
            </button>
            <span className="text-[12px] text-canvas-soft">Stream completed · Click to restart</span>
          </div>
        )}

        {/* Video Overlay Controls */}
        <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-ink via-ink/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-2 z-10">
          {/* Progress Scrubber */}
          <div className="flex items-center gap-2 w-full">
            <span className="text-[11px] font-mono text-canvas w-10 text-right">
              {formatTime(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 100}
              value={currentTime}
              onChange={handleSeek}
              className="flex-1 h-1 bg-ink/50 rounded-lg appearance-none cursor-pointer accent-primary hover:h-1.5 transition-all"
            />
            <span className="text-[11px] font-mono text-hairline w-10">
              {formatTime(duration)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {/* Play / Pause */}
              <button
                onClick={togglePlay}
                className="p-1.5 rounded-md hover:bg-white/10 text-white transition-colors"
                title={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              </button>

              {/* Replay */}
              <button
                onClick={replayVideo}
                className="p-1.5 rounded-md hover:bg-white/10 text-hairline hover:text-white transition-colors"
                title="Replay from start"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              {/* Skip Back 10s */}
              <button
                onClick={() => skipSeconds(-10)}
                className="p-1.5 rounded-md hover:bg-white/10 text-hairline hover:text-white transition-colors text-[10px] font-mono"
                title="Rewind 10 seconds"
              >
                -10s
              </button>

              {/* Skip Forward 10s */}
              <button
                onClick={() => skipSeconds(10)}
                className="p-1.5 rounded-md hover:bg-white/10 text-hairline hover:text-white transition-colors text-[10px] font-mono"
                title="Forward 10 seconds"
              >
                +10s
              </button>

              {/* Volume / Mute */}
              <button
                onClick={toggleMute}
                className="p-1.5 rounded-md hover:bg-white/10 text-white transition-colors ml-1"
                title={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>

              {title && (
                <span className="text-[12px] text-hairline truncate max-w-[180px] hidden sm:inline ml-2">
                  {title}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 relative">
              {/* Loop Toggle */}
              <button
                onClick={toggleLoop}
                className={`p-1.5 rounded-md transition-colors ${
                  isLooping ? 'bg-primary text-white' : 'hover:bg-white/10 text-hairline hover:text-white'
                }`}
                title={isLooping ? 'Looping enabled' : 'Enable loop'}
              >
                <Repeat className="w-4 h-4" />
              </button>

              {/* Quality Selector */}
              <div className="relative">
                <button
                  onClick={() => setShowQualityMenu(!showQualityMenu)}
                  className="flex items-center gap-1 text-[11px] font-mono text-hairline hover:text-white px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/10"
                >
                  <Settings className="w-3.5 h-3.5" />
                  {currentLevel === -1
                    ? 'Auto'
                    : `${levels.find((l) => l.id === currentLevel)?.height}p`}
                </button>

                {showQualityMenu && (
                  <div className="absolute right-0 bottom-8 w-36 bg-surface-card border border-hairline rounded-md overflow-hidden py-1 z-30 shadow-none">
                    <button
                      onClick={() => setQuality(-1)}
                      className="w-full px-3 py-1.5 text-left text-[12px] text-ink hover:bg-canvas-soft flex items-center justify-between"
                    >
                      <span>Auto (Adaptive)</span>
                      {currentLevel === -1 && <Check className="w-3.5 h-3.5 text-primary" />}
                    </button>
                    {levels.map((lvl) => (
                      <button
                        key={lvl.id}
                        onClick={() => setQuality(lvl.id)}
                        className="w-full px-3 py-1.5 text-left text-[12px] text-ink hover:bg-canvas-soft flex items-center justify-between font-mono"
                      >
                        <span>{lvl.height}p ({lvl.bitrate}k)</span>
                        {currentLevel === lvl.id && <Check className="w-3.5 h-3.5 text-primary" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Fullscreen */}
              <button
                onClick={toggleFullscreen}
                className="p-1.5 rounded-md hover:bg-white/10 text-white transition-colors"
                title="Fullscreen"
              >
                <Maximize className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
