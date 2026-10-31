'use client';

import React, { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';
import { Play, Pause, Volume2, VolumeX, Maximize, Settings, Check, Film } from 'lucide-react';

interface HLSPlayerProps {
  src: string; // URL to master.m3u8
  poster?: string; // Auto-generated thumbnail URL
  title?: string;
}

export function HLSPlayer({ src, poster, title }: HLSPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);

  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [levels, setLevels] = useState<{ id: number; height: number; bitrate: number }[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1); // -1 = Auto
  const [showQualityMenu, setShowQualityMenu] = useState<boolean>(false);
  const [currentBitrate, setCurrentBitrate] = useState<number>(0);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    if (Hls.isSupported()) {
      const hls = new Hls({
        capLevelToPlayerSize: true,
        autoStartLoad: true,
      });
      hlsRef.current = hls;

      hls.loadSource(src);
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

      return () => {
        hls.destroy();
        hlsRef.current = null;
      };
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      // Native Safari HLS support
      video.src = src;
    }
  }, [src]);

  const togglePlay = () => {
    if (!videoRef.current) return;
    if (isPlaying) {
      videoRef.current.pause();
    } else {
      videoRef.current.play();
    }
    setIsPlaying(!isPlaying);
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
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

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <Film className="w-5 h-5 text-cyan-400" />
            Adaptive Bitrate Player
          </h2>
          <p className="text-slate-400 text-xs">
            HLS.js multi-bitrate stream delivered from MinIO S3 object storage.
          </p>
        </div>

        {currentBitrate > 0 && (
          <span className="text-[11px] font-mono bg-cyan-950/60 border border-cyan-800/60 text-cyan-400 px-2.5 py-1 rounded-md">
            Bitrate: {currentBitrate} kbps
          </span>
        )}
      </div>

      <div className="relative aspect-video bg-black rounded-lg overflow-hidden border border-slate-800 group">
        <video
          ref={videoRef}
          poster={poster}
          className="w-full h-full object-contain cursor-pointer"
          onClick={togglePlay}
          playsInline
        />

        {/* Custom Video Overlay Controls */}
        <div className="absolute inset-x-0 bottom-0 p-4 bg-gradient-to-t from-black/80 via-black/40 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              onClick={togglePlay}
              className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
            >
              {isPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
            </button>
            <button
              onClick={toggleMute}
              className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
            >
              {isMuted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            </button>
            {title && <span className="text-xs text-slate-300 font-medium truncate max-w-xs">{title}</span>}
          </div>

          <div className="flex items-center gap-3 relative">
            {/* Quality Selector */}
            <div className="relative">
              <button
                onClick={() => setShowQualityMenu(!showQualityMenu)}
                className="flex items-center gap-1.5 text-xs font-mono text-slate-300 hover:text-white px-2 py-1 rounded bg-black/40 hover:bg-white/10 border border-white/10"
              >
                <Settings className="w-3.5 h-3.5" />
                {currentLevel === -1
                  ? 'Auto'
                  : `${levels.find((l) => l.id === currentLevel)?.height}p`}
              </button>

              {showQualityMenu && (
                <div className="absolute right-0 bottom-8 w-36 bg-slate-900 border border-slate-800 rounded-lg shadow-xl overflow-hidden py-1 z-30">
                  <button
                    onClick={() => setQuality(-1)}
                    className="w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 flex items-center justify-between"
                  >
                    <span>Auto (Adaptive)</span>
                    {currentLevel === -1 && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                  </button>
                  {levels.map((lvl) => (
                    <button
                      key={lvl.id}
                      onClick={() => setQuality(lvl.id)}
                      className="w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-slate-800 flex items-center justify-between"
                    >
                      <span>{lvl.height}p ({lvl.bitrate}k)</span>
                      {currentLevel === lvl.id && <Check className="w-3.5 h-3.5 text-cyan-400" />}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              onClick={toggleFullscreen}
              className="p-1.5 rounded-full hover:bg-white/20 text-white transition-colors"
            >
              <Maximize className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
