'use client';

import React, { useState, useEffect } from 'react';
import { VideoUploader } from '../components/VideoUploader';
import { TaskDAGMonitor } from '../components/TaskDAGMonitor';
import { HLSPlayer } from '../components/HLSPlayer';
import { ThumbnailPicker } from '../components/ThumbnailPicker';
import { JobHistory } from '../components/JobHistory';
import { WorkerFleetStatus } from '../components/WorkerFleetStatus';
import { useSSE } from '../hooks/useSSE';
import { Radio, Layers, ShieldCheck, Zap, Sparkles, Activity, Cpu } from 'lucide-react';

export default function DashboardPage() {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);
  const [customPoster, setCustomPoster] = useState<string | null>(null);

  // Real-time Server-Sent Events subscriber hook
  const { tasks, jobStatus, overallProgress, isConnected, refetch } = useSSE(activeJobId);

  // Load latest job by default if none selected
  useEffect(() => {
    const loadInitialJob = async () => {
      try {
        const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
        const res = await fetch(`${apiUrl}/api/v1/jobs?limit=1`, { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data) && data.length > 0 && !activeJobId) {
            setActiveJobId(data[0].id);
            const parts = (data[0].sourceKey || '').split('/');
            setActiveFilename(parts[parts.length - 1] || 'Sample Media Stream');
          }
        }
      } catch (e) {
        console.warn('Initial job query deferred:', e);
      }
    };
    loadInitialJob();
  }, []);

  const handleUploadSuccess = (jobId: string, filename: string) => {
    setActiveJobId(jobId);
    setActiveFilename(filename);
    setCustomPoster(null);
  };

  const handleSelectJob = (jobId: string, filename?: string) => {
    setActiveJobId(jobId);
    if (filename) setActiveFilename(filename);
    setCustomPoster(null);
  };

  const minioUrl = process.env.NEXT_PUBLIC_MINIO_URL || 'http://localhost:9000';
  const bucket = 'rendrift';
  const hlsMasterUrl = activeJobId
    ? `${minioUrl}/${bucket}/media/${activeJobId}/master.m3u8`
    : '';
  const defaultPoster = activeJobId
    ? `${minioUrl}/${bucket}/media/${activeJobId}/thumb/best.jpg`
    : '';
  const posterUrl = customPoster || defaultPoster;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between selection:bg-cyan-500 selection:text-slate-950 font-sans">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-cyan-500 to-blue-600 flex items-center justify-center font-bold text-white shadow-lg shadow-cyan-500/25 ring-1 ring-white/20">
              R
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">
                  Rendrift
                </h1>
                <span className="text-[10px] uppercase font-mono tracking-wider bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded-full font-semibold">
                  Distributed Media Engine
                </span>
              </div>
              <p className="text-slate-400 text-xs mt-0.5">
                Zero-Buffer S3/MinIO Streaming Transcoder · Kafka & BullMQ DAG Backbone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs font-mono">
            <div className="flex items-center gap-2 bg-slate-900/90 border border-emerald-900/60 px-3 py-1.5 rounded-xl text-emerald-400 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="font-semibold">FLEET ONLINE</span>
            </div>
            <div className="hidden md:flex items-center gap-2 bg-slate-900/90 border border-slate-800 px-3 py-1.5 rounded-xl text-slate-400 shadow-sm">
              <Zap className="w-3.5 h-3.5 text-amber-400 fill-amber-400/20" />
              <span>FFMPEG STREAMING MODE</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Dashboard Canvas */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-7 flex-1 w-full">
        {/* Architectural Invariants Bar */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
            <div className="p-2.5 rounded-xl bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 shadow-sm">
              <Radio className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Zero-Buffer I/O Pipeline</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Pipes MinIO ◄► FFmpeg without buffering full files in RAM</p>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
            <div className="p-2.5 rounded-xl bg-blue-950/80 text-blue-400 border border-blue-800/60 shadow-sm">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Subtask DAG Architecture</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Parallel 1080p, 720p, 480p, 360p with fan-in HLS packaging</p>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 hover:border-slate-700/80 rounded-2xl p-4 flex items-center gap-3.5 backdrop-blur-sm transition-all shadow-sm">
            <div className="p-2.5 rounded-xl bg-emerald-950/80 text-emerald-400 border border-emerald-800/60 shadow-sm">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Derived Job State Invariant</h3>
              <p className="text-[11px] text-slate-400 mt-0.5">Single source of truth in PostgreSQL tasks table. Zero drift.</p>
            </div>
          </div>
        </section>

        {/* Primary Interactive Pipeline: Ingest & Active DAG Monitor */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <div className="lg:col-span-4">
            <VideoUploader onUploadSuccess={handleUploadSuccess} />
          </div>

          <div className="lg:col-span-8">
            <TaskDAGMonitor
              jobId={activeJobId}
              tasks={tasks}
              jobStatus={jobStatus}
              overallProgress={overallProgress}
              isConnected={isConnected}
              onRetry={refetch}
            />
          </div>
        </div>

        {/* Video Player & AI Thumbnail Gallery */}
        {activeJobId && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-in fade-in duration-300">
            <div className="lg:col-span-7">
              <HLSPlayer
                src={hlsMasterUrl}
                poster={posterUrl}
                title={activeFilename || 'Active Job Stream'}
              />
            </div>
            <div className="lg:col-span-5">
              <ThumbnailPicker
                jobId={activeJobId}
                onSelectThumbnail={(url) => setCustomPoster(url)}
              />
            </div>
          </div>
        )}

        {/* Cluster Fleet Telemetry & Persistent Audit Trail */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <WorkerFleetStatus />
          <JobHistory
            currentJobId={activeJobId}
            onSelectJob={handleSelectJob}
          />
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 py-6 text-center text-xs text-slate-500 font-mono">
        Rendrift Media Processing Pipeline · Built with Go, Kafka, BullMQ, Redis, FFmpeg, and Next.js 14
      </footer>
    </div>
  );
}
