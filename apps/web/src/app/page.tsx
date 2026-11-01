'use client';

import React, { useState, useEffect } from 'react';
import { Navbar, NavigationTab } from '../components/Navbar';
import { PublicVideoFeed } from '../components/PublicVideoFeed';
import { VideoUploader } from '../components/VideoUploader';
import { TaskDAGMonitor } from '../components/TaskDAGMonitor';
import { HLSPlayer } from '../components/HLSPlayer';
import { ThumbnailPicker } from '../components/ThumbnailPicker';
import { JobHistory } from '../components/JobHistory';
import { WorkerFleetStatus } from '../components/WorkerFleetStatus';
import { useSSE } from '../hooks/useSSE';
import { PublicVideo } from '../types';
import {
  Radio,
  Layers,
  ShieldCheck,
  Film,
  Download,
  Share2,
  Check,
  Sparkles,
  ArrowRight,
  ExternalLink,
  Eye,
  Calendar,
  Compass,
} from 'lucide-react';

export default function DashboardPage() {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('explore');
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);
  const [activeAuthor, setActiveAuthor] = useState<string | null>(null);
  const [activeViews, setActiveViews] = useState<number>(0);
  const [customPoster, setCustomPoster] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);

  // Real-time Server-Sent Events subscriber hook
  const { tasks, jobStatus, overallProgress, isConnected, refetch } = useSSE(activeJobId);

  // Load latest public video by default
  useEffect(() => {
    const loadInitialVideo = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
        const res = await fetch(`${apiUrl}/api/v1/videos?limit=1`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && !activeJobId) {
            setActiveJobId(data[0].id);
            setActiveFilename(data[0].title || 'Sample Media Stream');
            setActiveAuthor(data[0].authorName || 'Alex Rivers');
            setActiveViews(data[0].views || 0);
          }
        }
      } catch (e) {
        console.warn('Initial video query deferred:', e);
      }
    };
    loadInitialVideo();
  }, []);

  const handleUploadSuccess = (jobId: string, filename: string) => {
    setActiveJobId(jobId);
    setActiveFilename(filename);
    setActiveAuthor('You');
    setActiveViews(0);
    setCustomPoster(null);
    setCurrentTab('studio');
  };

  const handleSelectJob = (jobId: string, filename?: string) => {
    setActiveJobId(jobId);
    if (filename) setActiveFilename(filename);
    setCustomPoster(null);
  };

  const handleSelectPublicVideo = (video: PublicVideo) => {
    setActiveJobId(video.id);
    setActiveFilename(video.title);
    setActiveAuthor(video.authorName);
    setActiveViews(video.views);
    setCustomPoster(null);
    setCurrentTab('watch');
  };

  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
  const hlsMasterUrl = activeJobId
    ? `${apiBase}/api/v1/stream/${activeJobId}/master.m3u8`
    : '';
  const defaultPoster = activeJobId
    ? `${apiBase}/api/v1/stream/${activeJobId}/thumb/best.jpg`
    : '';
  const posterUrl = customPoster || defaultPoster;

  const copyShareLink = () => {
    if (typeof window !== 'undefined' && activeJobId) {
      navigator.clipboard.writeText(`${window.location.origin}?v=${activeJobId}`);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-cyan-500 selection:text-slate-950 font-sans">
        {/* SaaS Top Navigation Bar */}
        <Navbar
          currentTab={currentTab}
          onSelectTab={setCurrentTab}
          activeVideoTitle={activeFilename || undefined}
        />

      {/* Main SaaS Canvas */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8 flex-1 w-full">
        {/* TAB 1: EXPLORE PUBLIC SHOWCASE FEED */}
        {currentTab === 'explore' && (
          <section className="animate-in fade-in duration-200">
            <PublicVideoFeed
              onSelectVideo={handleSelectPublicVideo}
              onGoToStudio={() => setCurrentTab('studio')}
            />
          </section>
        )}

        {/* TAB 2: STUDIO INGEST & LIVE DAG MONITOR */}
        {currentTab === 'studio' && (
          <div className="space-y-7 animate-in fade-in duration-200">
            {/* Architectural Invariants Bar */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
                <div className="p-2.5 rounded-xl bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 shadow-sm">
                  <Radio className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">Zero-Buffer I/O Pipeline</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Pipes MinIO ◄► FFmpeg without buffering full files in RAM
                  </p>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
                <div className="p-2.5 rounded-xl bg-blue-950/80 text-blue-400 border border-blue-800/60 shadow-sm">
                  <Layers className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">Subtask DAG Architecture</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Parallel 1080p, 720p, 480p, 360p with fan-in HLS packaging
                  </p>
                </div>
              </div>

              <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
                <div className="p-2.5 rounded-xl bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 shadow-sm">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-semibold text-slate-200">Derived Job State Invariant</h3>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Single source of truth in PostgreSQL tasks table. Zero drift.
                  </p>
                </div>
              </div>
            </section>

            {/* Ingest and Active Monitor Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-4">
                <VideoUploader onUploadSuccess={handleUploadSuccess} />
              </div>

              <div className="lg:col-span-8 flex flex-col justify-between">
                <TaskDAGMonitor
                  jobId={activeJobId}
                  tasks={tasks}
                  jobStatus={jobStatus}
                  overallProgress={overallProgress}
                  isConnected={isConnected}
                  onRetry={refetch}
                />

                {/* Quick Watch Action Bar if Completed */}
                {jobStatus === 'completed' && (
                  <div className="mt-4 p-4 rounded-xl bg-gradient-to-r from-cyan-950/60 via-slate-900 to-slate-900 border border-cyan-800/60 flex items-center justify-between animate-in fade-in">
                    <div className="flex items-center gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-ping" />
                      <div>
                        <div className="text-xs font-semibold text-white">
                          Transcoding Pipeline Completed!
                        </div>
                        <div className="text-[11px] text-slate-400">
                          Multi-bitrate HLS package and OpenCV thumbnail gallery are ready for playback.
                        </div>
                      </div>
                    </div>
                    <button
                      onClick={() => setCurrentTab('watch')}
                      className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 transition-all"
                    >
                      <span>Open Watch View</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Recent Job History Audit */}
            <div className="pt-2">
              <JobHistory currentJobId={activeJobId} onSelectJob={handleSelectJob} />
            </div>
          </div>
        )}

        {/* TAB 3: DEDICATED CINEMATIC WATCH VIEW */}
        {currentTab === 'watch' && (
          <div className="space-y-6 animate-in fade-in duration-200">
            {activeJobId ? (
              <div className="space-y-6">
                {/* Cinema Player Area */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  <div className="lg:col-span-8 space-y-4">
                    <HLSPlayer
                      src={hlsMasterUrl}
                      poster={posterUrl}
                      title={activeFilename || 'Public Video Stream'}
                      authorName={activeAuthor || 'Alex Rivers'}
                      views={activeViews}
                    />

                    {/* Metadata, Author, Views & Action Strip */}
                    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div>
                        <h2 className="text-lg font-bold text-white tracking-tight">
                          {activeFilename || 'Adaptive Video Stream'}
                        </h2>
                        <div className="flex items-center gap-3 text-xs text-slate-400 mt-1">
                          <span className="text-cyan-400 font-medium">
                            {activeAuthor || 'Alex Rivers'}
                          </span>
                          <span>•</span>
                          <span className="flex items-center gap-1">
                            <Eye className="w-3.5 h-3.5 text-cyan-400" />
                            {activeViews} views
                          </span>
                          <span>•</span>
                          <span className="font-mono bg-cyan-950/80 text-cyan-300 border border-cyan-800/60 px-2 py-0.5 rounded text-[10px]">
                            HLS fMP4 ABR
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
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
                          href={`${apiBase}/api/v1/stream/${activeJobId}/1080p/index.mp4`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 text-xs font-semibold flex items-center gap-2 border border-cyan-500/30 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Direct MP4</span>
                        </a>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: AI Thumbnail Gallery */}
                  <div className="lg:col-span-4 space-y-6">
                    <ThumbnailPicker
                      jobId={activeJobId}
                      onSelectThumbnail={(url) => setCustomPoster(url)}
                    />

                    {/* Stream Delivery Specs Box */}
                    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-5 text-xs space-y-3">
                      <h4 className="font-semibold text-slate-200 flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-cyan-400" />
                        ABR Stream Manifests
                      </h4>
                      <p className="text-slate-400 text-[11px]">
                        Multi-bitrate variant playlists generated via Rendrift DAG Packager.
                      </p>

                      <div className="space-y-1.5 font-mono text-[11px]">
                        <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                          <span className="text-cyan-400">Master:</span> /api/v1/stream/{activeJobId}/master.m3u8
                        </div>
                        <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                          <span className="text-blue-400">1080p:</span> 1920x1080 · 5000 kbps
                        </div>
                        <div className="p-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 truncate">
                          <span className="text-emerald-400">720p:</span> 1280x720 · 2800 kbps
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-20 bg-slate-900/30 border border-dashed border-slate-800 rounded-2xl p-8">
                <Film className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                <h3 className="text-base font-semibold text-white">No video selected</h3>
                <p className="text-xs text-slate-400 mt-1 mb-4">
                  Select a video from the Explore showcase or upload a new media stream.
                </p>
                <button
                  onClick={() => setCurrentTab('explore')}
                  className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs inline-flex items-center gap-2"
                >
                  <Compass className="w-3.5 h-3.5" />
                  <span>Explore Showcase</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 4: DISTRIBUTED CLUSTER FLEET */}
        {currentTab === 'fleet' && (
          <div className="space-y-7 animate-in fade-in duration-200">
            <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <WorkerFleetStatus />
              <JobHistory currentJobId={activeJobId} onSelectJob={handleSelectJob} />
            </section>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500 font-mono">
        Rendrift Cloud SaaS · Built with Go, Kafka, BullMQ, Redis, MinIO S3, FFmpeg, and Next.js 14
      </footer>
    </div>
  );
}
