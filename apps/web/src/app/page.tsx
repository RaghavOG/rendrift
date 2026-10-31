'use client';

import React, { useState } from 'react';
import { VideoUploader } from '../components/VideoUploader';
import { TaskDAGMonitor } from '../components/TaskDAGMonitor';
import { HLSPlayer } from '../components/HLSPlayer';
import { ThumbnailPicker } from '../components/ThumbnailPicker';
import { JobHistory } from '../components/JobHistory';
import { WorkerFleetStatus } from '../components/WorkerFleetStatus';
import { useSSE } from '../hooks/useSSE';
import { Radio, Layers, ShieldCheck, Zap } from 'lucide-react';

export default function DashboardPage() {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);

  // Real-time Server-Sent Events subscriber hook
  const { tasks, jobStatus, overallProgress, isConnected } = useSSE(activeJobId);

  const handleUploadSuccess = (jobId: string, filename: string) => {
    setActiveJobId(jobId);
    setActiveFilename(filename);
  };

  const minioUrl = process.env.NEXT_PUBLIC_MINIO_URL || 'http://localhost:9000';
  const bucket = 'rendrift';
  const hlsMasterUrl = activeJobId
    ? `${minioUrl}/${bucket}/media/${activeJobId}/master.m3u8`
    : '';
  const posterUrl = activeJobId
    ? `${minioUrl}/${bucket}/media/${activeJobId}/thumb/best.jpg`
    : '';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between">
      {/* Top Navbar */}
      <header className="border-b border-slate-800/80 bg-slate-950/80 backdrop-blur sticky top-0 z-40 px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-cyan-600 to-blue-500 flex items-center justify-center font-bold text-white shadow-lg shadow-cyan-500/20">
              R
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
                Rendrift
                <span className="text-[10px] uppercase font-mono tracking-wider bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded-full">
                  Distributed Media Engine
                </span>
              </h1>
              <p className="text-slate-400 text-xs">
                Next-Gen S3/MinIO Streaming Transcoder · Kafka & BullMQ DAG Backbone
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-xs font-mono">
            <div className="flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-emerald-400">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>SERVICES ONLINE</span>
            </div>
            <div className="hidden md:flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-lg text-slate-400">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>FFMPEG STREAMING MODE</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8 flex-1 w-full">
        {/* Core Architecture Invariants Banner */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-slate-900/40 border border-slate-800/80 rounded-lg p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-md bg-cyan-950/60 text-cyan-400 border border-cyan-800/50">
              <Radio className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Zero-Buffer I/O</h3>
              <p className="text-[11px] text-slate-400">Pipes MinIO ◄► FFmpeg without holding full file in RAM</p>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 rounded-lg p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-md bg-blue-950/60 text-blue-400 border border-blue-800/50">
              <Layers className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Subtask DAG Model</h3>
              <p className="text-[11px] text-slate-400">Parallel 1080p, 720p, 480p, 360p with fan-in HLS packaging</p>
            </div>
          </div>

          <div className="bg-slate-900/40 border border-slate-800/80 rounded-lg p-3.5 flex items-center gap-3">
            <div className="p-2 rounded-md bg-emerald-950/60 text-emerald-400 border border-emerald-800/50">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-semibold text-slate-200">Derived Job State</h3>
              <p className="text-[11px] text-slate-400">Single source of truth in PostgreSQL tasks table</p>
            </div>
          </div>
        </section>

        {/* Primary Interactive Pipeline */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Upload Component */}
          <div className="lg:col-span-4">
            <VideoUploader onUploadSuccess={handleUploadSuccess} />
          </div>

          {/* Right Column: Active DAG Monitor */}
          <div className="lg:col-span-8">
            <TaskDAGMonitor
              jobId={activeJobId}
              tasks={tasks}
              jobStatus={jobStatus}
              overallProgress={overallProgress}
              isConnected={isConnected}
            />
          </div>
        </div>

        {/* Video Player & AI Thumbnail Gallery (Visible when job is active or completed) */}
        {activeJobId && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7">
              <HLSPlayer
                src={hlsMasterUrl}
                poster={posterUrl}
                title={activeFilename || 'Active Job Stream'}
              />
            </div>
            <div className="lg:col-span-5">
              <ThumbnailPicker jobId={activeJobId} />
            </div>
          </div>
        )}

        {/* Cluster Fleet Health & Persistent Audit Trail */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <WorkerFleetStatus />
          <JobHistory
            currentJobId={activeJobId}
            onSelectJob={(jobId) => setActiveJobId(jobId)}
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
