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
  Compass,
  AlertCircle,
  Loader2,
  Film,
  Layers,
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
      <div className="flex flex-col items-center justify-center py-28 space-y-3">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
        <p className="text-[13px] text-body font-mono">Loading adaptive stream...</p>
      </div>
    );
  }

  if (error || !video) {
    return (
      <div className="text-center py-20 bg-surface-card border border-hairline rounded-lg p-8 max-w-lg mx-auto">
        <AlertCircle className="w-10 h-10 text-semantic-error mx-auto mb-3" />
        <h2 className="text-[18px] font-semibold text-ink mb-1">Stream Not Found</h2>
        <p className="text-[13px] text-body mb-6">
          The requested video stream ID could not be found or may still be processing in the transcode DAG.
        </p>
        <Link
          href="/explore"
          className="px-4 py-2 rounded-md bg-primary hover:bg-primary-hover text-white font-medium text-[13px] inline-flex items-center gap-2 transition-colors"
        >
          <span>Back to Explore Showcase</span>
        </Link>
      </div>
    );
  }

  const hlsUrl = `/api/v1/stream/${video.id}/master.m3u8`;
  const defaultPoster = `/api/v1/stream/${video.id}/thumb/best.jpg`;
  const posterUrl = customPoster || video.thumbnailUrl || defaultPoster;

  return (
    <div className="space-y-8">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center gap-2 text-[13px] text-muted">
        <Link href="/explore" className="hover:text-ink flex items-center gap-1 transition-colors">
          <Compass className="w-3.5 h-3.5" />
          <span>Showcase</span>
        </Link>
        <span>/</span>
        <span className="text-ink truncate max-w-md font-medium">{video.title}</span>
      </div>

      {/* Main Cinema Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Player & Metadata */}
        <div className="lg:col-span-8 space-y-6">
          <HLSPlayer
            src={hlsUrl}
            poster={posterUrl}
            title={video.title}
            authorName={video.authorName}
            views={video.views}
          />

          {/* Video Metadata & Creator Bar */}
          <div className="bg-surface-card border border-hairline rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h1 className="text-[22px] font-semibold text-ink tracking-tight mb-2">
                {video.title}
              </h1>

              <div className="flex flex-wrap items-center gap-3 text-[13px] text-body">
                <div className="flex items-center gap-2">
                  <img
                    src={
                      video.authorAvatar ||
                      `https://api.dicebear.com/7.x/initials/svg?seed=${video.authorName}`
                    }
                    alt={video.authorName}
                    className="w-4 h-4 rounded-full object-cover border border-hairline"
                  />
                  <span className="text-ink font-medium">{video.authorName}</span>
                </div>

                <span>·</span>

                <span className="flex items-center gap-1 font-mono text-[12px]">
                  <Eye className="w-3.5 h-3.5 text-body" />
                  <span>{video.views} views</span>
                </span>

                <span>·</span>

                <span className="flex items-center gap-1 font-mono text-[12px]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{formatDuration(video.durationS)}</span>
                </span>

                <span>·</span>

                <span className="font-mono bg-canvas-soft text-ink border border-hairline px-2 py-0.5 rounded-xs text-[11px]">
                  {video.resolution || '1080p FHD'}
                </span>

                <span>·</span>

                <span className="text-muted font-mono text-[12px]">{formatTimeAgo(video.createdAt)}</span>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-2 shrink-0">
              <button
                onClick={copyShareLink}
                className="px-3.5 py-2 rounded-md bg-surface-card hover:bg-canvas-soft text-ink text-[13px] font-medium flex items-center gap-2 border border-hairline transition-colors"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-semantic-success" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5 text-body" />
                    <span>Share</span>
                  </>
                )}
              </button>

              <a
                href={`${API_BASE}/api/v1/stream/${video.id}/1080p/index.mp4`}
                target="_blank"
                rel="noreferrer"
                download
                className="px-4 py-2 rounded-md bg-ink hover:bg-ink/90 text-canvas text-[13px] font-medium flex items-center gap-2 transition-colors"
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
          <div className="bg-surface-card border border-hairline rounded-lg p-5 text-[13px] space-y-3">
            <h4 className="font-semibold text-ink flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              ABR Stream Manifests
            </h4>
            <p className="text-body text-[12px]">
              Multi-bitrate variant playlists served via zero-buffer proxy.
            </p>

            <div className="space-y-1.5 font-mono text-[11px]">
              <div className="p-2 rounded-md bg-canvas-soft border border-hairline text-ink truncate">
                <span className="text-muted">Master:</span> /api/v1/stream/{video.id}/master.m3u8
              </div>
              <div className="p-2 rounded-md bg-canvas-soft border border-hairline text-ink truncate">
                <span className="text-muted">1080p:</span> 1920x1080 · 5000 kbps
              </div>
              <div className="p-2 rounded-md bg-canvas-soft border border-hairline text-ink truncate">
                <span className="text-muted">720p:</span> 1280x720 · 2800 kbps
              </div>
              <div className="p-2 rounded-md bg-canvas-soft border border-hairline text-ink truncate">
                <span className="text-muted">480p:</span> 854x480 · 1400 kbps
              </div>
              <div className="p-2 rounded-md bg-canvas-soft border border-hairline text-ink truncate">
                <span className="text-muted">360p:</span> 640x360 · 800 kbps
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* More Videos From Showcase */}
      {moreVideos.length > 0 && (
        <div className="pt-6 border-t border-hairline space-y-4">
          <h3 className="text-[18px] font-semibold text-ink flex items-center gap-2">
            <Film className="w-4 h-4 text-primary" />
            More Videos from Showcase
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {moreVideos.map((v) => (
              <Link
                key={v.id}
                href={`/watch/${v.id}`}
                className="group bg-surface-card hover:border-hairline-strong border border-hairline rounded-lg overflow-hidden transition-colors flex flex-col justify-between"
              >
                <div className="relative aspect-video bg-canvas-soft overflow-hidden">
                  <img
                    src={v.thumbnailUrl.startsWith('http') ? v.thumbnailUrl : `${API_BASE}${v.thumbnailUrl}`}
                    alt={v.title}
                    onError={(e) => {
                      (e.target as HTMLImageElement).src =
                        'https://images.unsplash.com/photo-1536240478700-b869070f9279?w=800&auto=format&fit=crop&q=80';
                    }}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                  />
                  <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-xs bg-ink/90 text-[10px] font-mono text-canvas">
                    {formatDuration(v.durationS)}
                  </div>
                </div>

                <div className="p-4">
                  <h4 className="text-[14px] font-semibold text-ink group-hover:text-primary transition-colors line-clamp-1 mb-1">
                    {v.title}
                  </h4>
                  <div className="flex items-center justify-between text-[11px] text-muted font-mono">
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
