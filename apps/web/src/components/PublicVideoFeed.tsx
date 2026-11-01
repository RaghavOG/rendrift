'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { PublicVideo } from '../types';
import {
  Play,
  Eye,
  Clock,
  Search,
  Filter,
  RefreshCw,
  Film,
  Sparkles,
  ArrowRight,
  TrendingUp,
} from 'lucide-react';

interface PublicVideoFeedProps {
  onSelectVideo?: (video: PublicVideo) => void;
  onGoToStudio?: () => void;
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';

export function PublicVideoFeed({ onSelectVideo, onGoToStudio }: PublicVideoFeedProps) {
  const router = useRouter();
  const [videos, setVideos] = useState<PublicVideo[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [resolutionFilter, setResolutionFilter] = useState<string>('all');

  const fetchVideos = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/v1/videos?limit=50`);
      if (res.ok) {
        const data = await res.json();
        setVideos(data || []);
      }
    } catch (e) {
      console.warn('Failed to load public videos:', e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchVideos();
  }, []);

  const handleCardClick = (video: PublicVideo) => {
    if (onSelectVideo) {
      onSelectVideo(video);
    } else {
      router.push(`/watch/${video.id}`);
    }
  };

  const handleStudioClick = () => {
    if (onGoToStudio) {
      onGoToStudio();
    } else {
      router.push('/studio');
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

  const filteredVideos = videos.filter((v) => {
    const matchesSearch =
      v.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      v.authorName.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesRes =
      resolutionFilter === 'all' ||
      (resolutionFilter === '1080p' && (v.resolution.includes('1080') || v.resolution.includes('1920'))) ||
      (resolutionFilter === '720p' && (v.resolution.includes('720') || v.resolution.includes('1280')));
    return matchesSearch && matchesRes;
  });

  return (
    <div className="space-y-6">
      {/* Hero SaaS Showcase Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-slate-900 via-cyan-950/40 to-slate-900 border border-slate-800 p-8 shadow-xl">
        <div className="relative z-10 max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-cyan-400 text-xs font-semibold mb-3">
            <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
            <span>Public Media Cloud & Adaptive Streaming</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mb-2">
            Explore High-Definition Video Streams
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed mb-5">
            Distributed transcode pipeline delivering multi-bitrate HLS adaptive playback directly
            from MinIO object storage with zero memory buffering.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleStudioClick}
              className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-2 shadow-lg shadow-cyan-500/25 transition-all transform hover:scale-105"
            >
              <span>Ingest New Media Stream</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={fetchVideos}
              className="px-3.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 text-slate-300 text-xs font-medium flex items-center gap-2 border border-slate-700 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh Feed</span>
            </button>
          </div>
        </div>

        {/* Decorative backdrop glow */}
        <div className="absolute right-0 top-0 -mt-12 -mr-12 w-96 h-96 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-slate-900/60 border border-slate-800 rounded-xl p-3">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search videos or creators..."
            className="w-full bg-slate-950/80 border border-slate-800 focus:border-cyan-500 rounded-lg pl-9 pr-3 py-1.5 text-xs text-white placeholder-slate-500 outline-none transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          <span className="text-[11px] font-mono uppercase text-slate-500 mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Filter:
          </span>
          {['all', '1080p', '720p'].map((tier) => (
            <button
              key={tier}
              onClick={() => setResolutionFilter(tier)}
              className={`px-3 py-1 rounded-lg text-xs font-medium capitalize transition-all ${
                resolutionFilter === tier
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40'
                  : 'bg-slate-950/60 text-slate-400 hover:text-slate-200 border border-slate-800'
              }`}
            >
              {tier === 'all' ? 'All Resolutions' : tier}
            </button>
          ))}
        </div>
      </div>

      {/* Video Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-slate-900/40 border border-slate-800/80 rounded-xl overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-slate-800/60" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 bg-slate-800 rounded w-3/4" />
                <div className="h-3 bg-slate-800/60 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="text-center py-16 bg-slate-900/30 border border-dashed border-slate-800 rounded-2xl p-8">
          <Film className="w-12 h-12 text-slate-600 mx-auto mb-3" />
          <h3 className="text-base font-semibold text-slate-200">No public videos found</h3>
          <p className="text-xs text-slate-400 max-w-sm mx-auto mt-1 mb-5">
            {searchQuery
              ? `No videos match "${searchQuery}". Try clearing search.`
              : 'Be the first creator to transcode and publish an adaptive video stream to the public feed!'}
          </p>
          <button
            onClick={handleStudioClick}
            className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2 shadow-lg shadow-cyan-500/25 transition-all"
          >
            <span>Upload to Rendrift</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVideos.map((video) => (
            <div
              key={video.id}
              onClick={() => handleCardClick(video)}
              className="group bg-slate-900/60 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 rounded-xl overflow-hidden cursor-pointer transition-all duration-300 hover:shadow-xl hover:shadow-cyan-500/10 hover:-translate-y-1 flex flex-col justify-between"
            >
              {/* Thumbnail Area */}
              <div className="relative aspect-video bg-slate-950 overflow-hidden">
                <img
                  src={
                    video.thumbnailUrl.startsWith('http')
                      ? video.thumbnailUrl
                      : `${API_BASE}${video.thumbnailUrl}`
                  }
                  alt={video.title}
                  onError={(e) => {
                    // Fallback to placeholder if thumbnail is still processing
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1536240478700-b869070f9279?w=800&auto=format&fit=crop&q=80';
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />

                {/* Duration Badge */}
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 backdrop-blur-sm text-[10px] font-mono text-white flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  <span>{formatDuration(video.durationS)}</span>
                </div>

                {/* Resolution Badge */}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-cyan-950/80 border border-cyan-800/80 text-[10px] font-mono font-semibold text-cyan-300">
                  {video.resolution || '1080p FHD'}
                </div>

                {/* Hover Play Icon Overlay */}
                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="w-12 h-12 rounded-full bg-cyan-500 text-slate-950 flex items-center justify-center shadow-lg shadow-cyan-500/30 transform group-hover:scale-110 transition-transform">
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  </div>
                </div>
              </div>

              {/* Video Info */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-100 group-hover:text-cyan-400 transition-colors line-clamp-1 mb-2">
                    {video.title}
                  </h3>
                  <div className="flex items-center gap-2 mb-3">
                    <img
                      src={
                        video.authorAvatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${video.authorName}`
                      }
                      alt={video.authorName}
                      className="w-5 h-5 rounded-full object-cover border border-slate-700"
                    />
                    <span className="text-xs text-slate-400">{video.authorName}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px] text-slate-500 font-mono">
                  <span className="flex items-center gap-1">
                    <Eye className="w-3 h-3 text-cyan-400" />
                    <span>{video.views} views</span>
                  </span>
                  <span>{formatTimeAgo(video.createdAt)}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
