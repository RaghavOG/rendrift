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
    <div className="space-y-8">
      {/* Architectural Invariants Bar */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-surface-card border border-hairline rounded-lg p-4 flex items-center gap-3">
          <div className="p-2 rounded-md bg-canvas-soft text-ink border border-hairline">
            <Radio className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Zero-Buffer I/O Pipeline</h3>
            <p className="text-[12px] text-body mt-0.5">
              Pipes MinIO ◄► FFmpeg without holding full file in RAM
            </p>
          </div>
        </div>

        <div className="bg-surface-card border border-hairline rounded-lg p-4 flex items-center gap-3">
          <div className="p-2 rounded-md bg-canvas-soft text-ink border border-hairline">
            <Layers className="w-4 h-4 text-timeline-edit" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Subtask DAG Architecture</h3>
            <p className="text-[12px] text-body mt-0.5">
              Parallel 1080p, 720p, 480p, 360p with fan-in HLS packaging
            </p>
          </div>
        </div>

        <div className="bg-surface-card border border-hairline rounded-lg p-4 flex items-center gap-3">
          <div className="p-2 rounded-md bg-canvas-soft text-ink border border-hairline">
            <ShieldCheck className="w-4 h-4 text-semantic-success" />
          </div>
          <div>
            <h3 className="text-[13px] font-semibold text-ink">Derived Job State Invariant</h3>
            <p className="text-[12px] text-body mt-0.5">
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
            <div className="mt-4 p-4 rounded-lg bg-surface-card border border-hairline-strong flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="w-2 h-2 rounded-full bg-timeline-done inline-block" />
                <div>
                  <div className="text-[13px] font-semibold text-ink">
                    Transcoding Pipeline Completed
                  </div>
                  <div className="text-[12px] text-body">
                    Multi-bitrate HLS package and OpenCV thumbnail gallery ready for adaptive playback.
                  </div>
                </div>
              </div>
              <Link
                href={`/watch/${activeJobId}`}
                className="px-4 py-2 rounded-md bg-primary hover:bg-primary-hover active:bg-primary-active text-white font-medium text-[13px] flex items-center gap-1.5 transition-colors"
              >
                <span>Open Watch Page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </div>

      {/* Recent Job History Audit */}
      <div>
        <JobHistory currentJobId={activeJobId} onSelectJob={handleSelectJob} />
      </div>
    </div>
  );
}
