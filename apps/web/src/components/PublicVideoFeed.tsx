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
  ArrowRight,
  Layers,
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
    <div className="space-y-8">
      {/* Editorial Hero Band */}
      <div className="bg-surface-card border border-hairline rounded-lg p-8 sm:p-10">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-pill bg-canvas-soft border border-hairline text-ink text-[11px] font-semibold uppercase tracking-caption mb-4">
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
            <span>Distributed Media Engine · Multi-Bitrate HLS</span>
          </div>
          <h1 className="text-[34px] sm:text-[42px] font-normal leading-[1.15] tracking-display-lg text-ink mb-3 font-display">
            High-fidelity video streams. Built for developer clouds.
          </h1>
          <p className="text-[16px] text-body leading-[1.5] mb-6">
            Rendrift pipelines video directly between MinIO object storage and distributed transcode workers with zero memory buffering. Experience adaptive bitrate streaming with OpenCV AI thumbnail extraction.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleStudioClick}
              className="px-5 py-2.5 rounded-md bg-primary hover:bg-primary-hover text-white font-medium text-[14px] flex items-center gap-2 transition-colors"
            >
              <span>Studio Ingest Pipeline</span>
              <ArrowRight className="w-4 h-4" />
            </button>
            <button
              onClick={fetchVideos}
              className="px-4 py-2.5 rounded-md bg-surface-card hover:bg-canvas-soft text-ink text-[14px] font-medium flex items-center gap-2 border border-hairline transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-primary' : ''}`} />
              <span>Refresh Showcase</span>
            </button>
          </div>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-surface-card border border-hairline rounded-lg p-3">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search videos or creators..."
            className="w-full bg-canvas-soft border border-hairline focus:border-ink rounded-md pl-9 pr-3 py-1.5 text-[13px] text-ink placeholder-muted outline-none transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0 font-mono text-[11px]">
          <span className="uppercase text-muted mr-1 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Tier:
          </span>
          {['all', '1080p', '720p'].map((tier) => (
            <button
              key={tier}
              onClick={() => setResolutionFilter(tier)}
              className={`px-3 py-1 rounded-md text-[12px] font-medium transition-colors ${
                resolutionFilter === tier
                  ? 'bg-ink text-canvas'
                  : 'bg-canvas-soft text-body hover:text-ink border border-hairline'
              }`}
            >
              {tier === 'all' ? 'All Tiers' : tier}
            </button>
          ))}
        </div>
      </div>

      {/* Video Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-surface-card border border-hairline rounded-lg overflow-hidden animate-pulse"
            >
              <div className="aspect-video bg-hairline-soft" />
              <div className="p-4 space-y-2.5">
                <div className="h-4 bg-hairline rounded w-3/4" />
                <div className="h-3 bg-hairline-soft rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredVideos.length === 0 ? (
        <div className="text-center py-16 bg-surface-card border border-dashed border-hairline-strong rounded-lg p-8">
          <Film className="w-10 h-10 text-muted mx-auto mb-3" />
          <h3 className="text-[18px] font-semibold text-ink">No public videos found</h3>
          <p className="text-[14px] text-body max-w-sm mx-auto mt-1 mb-6">
            {searchQuery
              ? `No videos match "${searchQuery}". Clear query to view all.`
              : 'Be the first creator to transcode and publish an adaptive stream to the public feed!'}
          </p>
          <button
            onClick={handleStudioClick}
            className="px-4 py-2 rounded-md bg-primary hover:bg-primary-hover text-white text-[13px] font-medium inline-flex items-center gap-2 transition-colors"
          >
            <span>Upload First Video</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredVideos.map((video) => (
            <div
              key={video.id}
              onClick={() => handleCardClick(video)}
              className="group bg-surface-card hover:border-hairline-strong border border-hairline rounded-lg overflow-hidden cursor-pointer transition-colors flex flex-col justify-between"
            >
              {/* Thumbnail Area */}
              <div className="relative aspect-video bg-canvas-soft overflow-hidden">
                <img
                  src={
                    video.thumbnailUrl.startsWith('http')
                      ? video.thumbnailUrl
                      : `${API_BASE}${video.thumbnailUrl}`
                  }
                  alt={video.title}
                  onError={(e) => {
                    (e.target as HTMLImageElement).src =
                      'https://images.unsplash.com/photo-1536240478700-b869070f9279?w=800&auto=format&fit=crop&q=80';
                  }}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />

                {/* Duration Badge */}
                <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-xs bg-ink/90 text-[10px] font-mono text-canvas flex items-center gap-1">
                  <Clock className="w-2.5 h-2.5" />
                  <span>{formatDuration(video.durationS)}</span>
                </div>

                {/* Resolution Badge */}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded-xs bg-surface-card border border-hairline text-[10px] font-mono font-medium text-ink">
                  {video.resolution || '1080p FHD'}
                </div>

                {/* Hover Play Icon Overlay */}
                <div className="absolute inset-0 bg-ink/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                  <div className="w-10 h-10 rounded-md bg-surface-card text-ink flex items-center justify-center border border-hairline">
                    <Play className="w-4 h-4 fill-current ml-0.5 text-primary" />
                  </div>
                </div>
              </div>

              {/* Video Info */}
              <div className="p-4 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-[15px] font-semibold text-ink group-hover:text-primary transition-colors line-clamp-1 mb-1.5">
                    {video.title}
                  </h3>
                  <div className="flex items-center gap-2 mb-3">
                    <img
                      src={
                        video.authorAvatar ||
                        `https://api.dicebear.com/7.x/initials/svg?seed=${video.authorName}`
                      }
                      alt={video.authorName}
                      className="w-4 h-4 rounded-full object-cover border border-hairline"
                    />
                    <span className="text-[13px] text-body">{video.authorName}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2.5 border-t border-hairline text-[11px] text-muted font-mono">
                  <span className="flex items-center gap-1">
                    <Eye className="w-3 h-3 text-body" />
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
