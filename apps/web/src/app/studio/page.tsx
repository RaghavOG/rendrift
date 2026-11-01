'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { VideoUploader } from '../../components/VideoUploader';
import { TaskDAGMonitor } from '../../components/TaskDAGMonitor';
import { JobHistory } from '../../components/JobHistory';
import { useSSE } from '../../hooks/useSSE';
import {
  Radio,
  Layers,
  ShieldCheck,
  ArrowRight,
  Film,
  Sparkles,
} from 'lucide-react';

export default function StudioPage() {
  const [activeJobId, setActiveJobId] = useState<string | null>(null);
  const [activeFilename, setActiveFilename] = useState<string | null>(null);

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
            setActiveFilename(data[0].title || 'Sample Media Stream');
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
  };

  const handleSelectJob = (jobId: string, filename?: string) => {
    setActiveJobId(jobId);
    if (filename) setActiveFilename(filename);
  };

  return (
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
          {jobStatus === 'completed' && activeJobId && (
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
              <Link
                href={`/watch/${activeJobId}`}
                className="px-4 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-xs flex items-center gap-1.5 shadow-lg shadow-cyan-500/25 transition-all"
              >
                <span>Open Watch Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Recent Job History Audit */}
      <div className="pt-2">
        <JobHistory currentJobId={activeJobId} onSelectJob={handleSelectJob} />
      </div>
    </div>
  );
}
