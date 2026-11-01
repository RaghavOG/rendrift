'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { HLSPlayer } from '../../../components/HLSPlayer';
import { ThumbnailPicker } from '../../../components/ThumbnailPicker';
import { PublicVideo } from '../../../types';
import {
  Eye,
  Clock,
  Share2,
  Download,
  Check,
  Sparkles,
  ArrowLeft,
  Film,
  Compass,
  AlertCircle,
  Loader2,
} from 'lucide-react';

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export default function WatchPage() {
  const params = useParams();
  const id = Array.isArray(params?.id) ? params.id[0] : (params?.id as string);

  const [video, setVideo] = useState<PublicVideo | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [customPoster, setCustomPoster] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [moreVideos, setMoreVideos] = useState<PublicVideo[]>([]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);

    // Fetch video details
    fetch(`${API_BASE}/api/v1/videos/${id}`)
      .then((res) => {
        if (!res.ok) throw new Error('Video stream not found');
        return res.json();
      })
      .then((data: PublicVideo) => {
        setVideo(data);
      })
      .catch((err) => {
        setError(err.message || 'Failed to load video stream');
      })
      .finally(() => {
        setLoading(false);
      });

    // Fetch related videos
    fetch(`${API_BASE}/api/v1/videos?limit=4`)
      .then((res) => (res.ok ? res.json() : []))
      .then((data: PublicVideo[]) => {
        setMoreVideos((data || []).filter((v) => v.id !== id));
      })
      .catch(() => {});
  }, [id]);

  const copyShareLink = () => {
    if (typeof window !== 'undefined') {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  const formatDuration = (seconds: number) => {
    if (!seconds || isNaN(seconds)) return '00:00';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const formatTimeAgo = (dateStr: string) => {
    if (!dateStr) return 'Recently';
    const diff = (new Date().getTime() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-28 space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
        <p className="text-xs text-slate-400 font-mono">Loading adaptive media stream...</p>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="text-center py-20 bg-slate-900/40 border border-slate-800 rounded-2xl p-8 max-w-lg mx-auto">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto mb-3" />
        <h2 className="text-lg font-bold text-white mb-1">Stream Not Found</h2>
        <p className="text-xs text-slate-400 mb-6">
          The requested video stream ID could not be found or may still be processing in the transcode DAG.
        </p>
        <Link
          href="/explore"
          className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 transition-all"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Explore Showcase</span>
        </Link>
      </div>
    );
  }

  const hlsUrl = `/api/v1/stream/${video.id}/master.m3u8`;
  const defaultPoster = `/api/v1/stream/${video.id}/thumb/best.jpg`;
  const posterUrl = customPoster || video.thumbnailUrl || defaultPoster;

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-xs text-slate-400">
        <Link href="/explore" className="hover:text-cyan-400 flex items-center gap-1 transition-colors">
          <Compass className="w-3.5 h-3.5" />
          <span>Explore Showcase</span>
        </Link>
        <span>/</span>
        <span className="text-slate-200 truncate max-w-md">{video.title}</span>
      </div>

      {/* Main Cinema Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Player & Metadata */}
        <div className="lg:col-span-8 space-y-5">
          <HLSPlayer
            src={hlsUrl}
            poster={posterUrl}
            title={video.title}
            authorName={video.authorName}
            views={video.views}
          />

          {/* Video Metadata & Creator Bar */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-white tracking-tight mb-2">
                {video.title}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <img
                    src={
                      video.authorAvatar ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${video.authorName}`
                    }
                    alt={video.authorName}
                    className="w-5 h-5 rounded-full object-cover border border-slate-700"
                  />
                  <span className="text-cyan-400 font-medium">{video.authorName}</span>
                </div>

                <span>•</span>

                <span className="flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{video.views} views</span>
                </span>

                <span>•</span>

                <span className="flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatDuration(video.durationS)}</span>
                </span>

                <span>•</span>

                <span className="font-mono bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 px-2 py-0.5 rounded text-[10px]">
                  {video.resolution || '1080p FHD'}
                </span>

                <span>•</span>

                <span>{formatTimeAgo(video.createdAt)}</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={copyShareLink}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-medium flex items-center gap-2 border border-slate-700 transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share</span>
                  </>
                )}
              </button>

              <a
                href={`${API_BASE}/api/v1/stream/${video.id}/1080p/index.mp4`}
                target="_blank"
                rel="noreferrer"
                download
                className="px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 text-xs font-semibold flex items-center gap-2 border border-cyan-500/30 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Direct MP4</span>
              </a>
            </div>
          </div>
        </div>

        {/* Right Column: AI Thumbnail Gallery & Stream Specs */}
        <div className="lg:col-span-4 space-y-6">
          <ThumbnailPicker
            jobId={video.id}
            onSelectThumbnail={(url) => setCustomPoster(url)}
          />

          {/* Stream Technical Specs */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs space-y-3">
            <h4 className="font-semibold text-slate-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-cyan-400" />
              ABR Stream Manifests
            </h4>
            <p className="text-slate-400 text-[11px]">
              Multi-bitrate variant playlists served via zero-buffer Go proxy.
            </p>

            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                <span className="text-cyan-400">Master:</span> /api/v1/stream/{video.id}/master.m3u8
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                <span className="text-blue-400">1080p:</span> 1920x1080 · 5000 kbps
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                <span className="text-emerald-400">720p:</span> 1280x720 · 2800 kbps
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                <span className="text-amber-400">480p:</span> 854x480 · 1400 kbps
              </div>
              <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                <span className="text-purple-400">360p:</span> 640x360 · 800 kbps
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* More Videos From Showcase */}
      {moreVideos.length > 0 && (
        <div className="pt-6 border-t border-slate-800/80 space-y-4">
          <h3 className="text-base font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-cyan-400" />
            More Videos from Showcase
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {moreVideos.map((v) => (
              <Link
                key={v.id}
                href={`/watch/${v.id}`}
                className="group bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 rounded-xl overflow-hidden transition-all duration-300 hover:shadow-lg hover:shadow-cyan-500/10 hover:-translate-y-0.5 flex flex-col justify-between"
              >
                <div className="relative aspect-video bg-slate-950 overflow-hidden">
                  <img
                    src={v.thumbnailUrl.startsWith('http') ? v.thumbnailUrl : `${API_BASE}${v.thumbnailUrl}`}
                    alt={v.title}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1536240478700-b869070f9279?w=800&auto=format&fit=crop&q=80';
                    }}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                  <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-sm text-[10px] font-mono text-white">
                    {formatDuration(v.durationS)}
                  </div>
                </div>

                <div className="p-3.5">
                  <h4 className="text-xs font-semibold text-slate-100 group-hover:text-cyan-400 transition-colors line-clamp-1 mb-1.5">
                    {v.title}
                  </h4>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono">
                    <span>{v.authorName}</span>
                    <span>{v.views} views</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
