'use client';

import React from 'react';
import { TaskState, JobStatus, TaskType } from '../types';
import {
  CheckCircle2,
  Clock,
  AlertTriangle,
  PlayCircle,
  Layers,
  Cpu,
  Image as ImageIcon,
  RotateCcw,
  Sparkles,
  Zap,
} from 'lucide-react';

interface TaskDAGMonitorProps {
  jobId: string | null;
  tasks: TaskState[];
  jobStatus: JobStatus;
  overallProgress: number;
  isConnected: boolean;
  onRetry?: () => void;
}

const TASK_META: Record<TaskType, { title: string; desc: string; badge: string; icon: any }> = {
  transcode_1080p: {
    title: 'Transcode 1080p (FHD)',
    desc: 'H.264 high profile · 1920x1080 · 5000 kbps',
    badge: '1080p 60fps',
    icon: Cpu,
  },
  transcode_720p: {
    title: 'Transcode 720p (HD)',
    desc: 'H.264 main profile · 1280x720 · 2800 kbps',
    badge: '720p HD',
    icon: Cpu,
  },
  transcode_480p: {
    title: 'Transcode 480p (SD)',
    desc: 'H.264 baseline · 854x480 · 1400 kbps',
    badge: '480p SD',
    icon: Cpu,
  },
  transcode_360p: {
    title: 'Transcode 360p (Mobile)',
    desc: 'H.264 baseline · 640x360 · 800 kbps',
    badge: '360p Mobile',
    icon: Cpu,
  },
  thumbnail: {
    title: 'AI Smart Thumbnail Gallery',
    desc: 'Keyframe extraction · Sharpness variance scoring (Local Fallback)',
    badge: 'OpenCV / Heuristic',
    icon: ImageIcon,
  },
  hls_package: {
    title: 'HLS Master Packager (Fan-in)',
    desc: 'master.m3u8 playlist · fMP4 adaptive bitrate multi-variant manifest',
    badge: 'HLS v7 fMP4',
    icon: Layers,
  },
};

export function TaskDAGMonitor({
  jobId,
  tasks,
  jobStatus,
  overallProgress,
  isConnected,
  onRetry,
}: TaskDAGMonitorProps) {
  const isAllComplete = jobStatus === 'completed' || tasks.every((t) => t.status === 'completed');
  const displayProgress = isAllComplete ? 100 : overallProgress;

  const getStatusBadge = (status: JobStatus) => {
    if (status === 'completed' || isAllComplete) {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2.5 py-0.5 rounded-full">
          <CheckCircle2 className="w-3 h-3 text-emerald-400" />
          COMPLETED
        </span>
      );
    }
    if (status === 'processing') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cyan-400 bg-cyan-950/80 border border-cyan-800/80 px-2.5 py-0.5 rounded-full animate-pulse">
          <PlayCircle className="w-3 h-3 text-cyan-400" />
          PROCESSING
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-400 bg-rose-950/80 border border-rose-800/80 px-2.5 py-0.5 rounded-full">
          <AlertTriangle className="w-3 h-3 text-rose-400" />
          FAILED
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded-full">
        <Clock className="w-3 h-3 text-slate-500" />
        PENDING
      </span>
    );
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-all rounded-2xl p-6 shadow-xl backdrop-blur-sm flex flex-col justify-between">
      <div>
        {/* Header with SSE Connection Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2.5">
              <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-800/60 text-cyan-400">
                <Layers className="w-4 h-4" />
              </div>
              Task DAG State Machine
            </h2>
            <p className="text-slate-400 text-xs mt-1">
              Derived job state streamed via Server-Sent Events (SSE). Zero database polling loops.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {jobId && (
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-3 py-1 rounded-full border shadow-sm transition-all ${
                  isAllComplete
                    ? 'bg-emerald-950/80 text-emerald-400 border-emerald-800/80'
                    : isConnected
                    ? 'bg-cyan-950/80 text-cyan-400 border-cyan-800/80'
                    : 'bg-amber-950/80 text-amber-400 border-amber-800/80'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isAllComplete
                      ? 'bg-emerald-400'
                      : isConnected
                      ? 'bg-cyan-400 animate-pulse'
                      : 'bg-amber-400 animate-ping'
                  }`}
                />
                {isAllComplete
                  ? 'DAG COMPLETED'
                  : isConnected
                  ? 'LIVE SSE'
                  : 'CONNECTING'}
              </span>
            )}
            {onRetry && (
              <button
                onClick={onRetry}
                className="px-2.5 py-1 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all flex items-center gap-1 border border-slate-700"
                title="Re-run pipeline tasks"
              >
                <RotateCcw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        </div>

        {/* Job ID Bar & Progress */}
        {jobId ? (
          <div className="p-4 bg-slate-950/80 border border-slate-800/90 rounded-xl mb-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="text-slate-500">Job ID:</span>
                <span className="text-cyan-400 font-semibold selection:bg-cyan-900">{jobId}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-400">Overall:</span>
                <span className="text-white font-bold">{displayProgress}%</span>
                {getStatusBadge(isAllComplete ? 'completed' : jobStatus)}
              </div>
            </div>

            {/* Glowing Gradient Progress Bar */}
            <div className="w-full bg-slate-900 rounded-full h-2 overflow-hidden border border-slate-800/80 relative">
              <div
                className={`h-full transition-all duration-500 rounded-full ${
                  isAllComplete
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400'
                    : 'bg-gradient-to-r from-cyan-500 via-blue-500 to-emerald-400'
                }`}
                style={{ width: `${displayProgress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="p-6 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500 font-mono mb-5">
            Select a job or ingest a video to view real-time DAG execution.
          </div>
        )}

        {/* Task Nodes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {tasks.map((task) => {
            const meta = TASK_META[task.type];
            const Icon = meta.icon;
            const isCompleted = isAllComplete || task.status === 'completed';
            const progress = isCompleted ? 100 : task.progress;

            return (
              <div
                key={task.type}
                className={`p-3.5 rounded-xl border transition-all ${
                  isCompleted
                    ? 'bg-slate-950/80 border-emerald-900/40 hover:border-emerald-700/50'
                    : task.status === 'processing'
                    ? 'bg-cyan-950/20 border-cyan-800/60 shadow-lg shadow-cyan-500/5'
                    : 'bg-slate-950/60 border-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`p-2 rounded-lg border shrink-0 ${
                        isCompleted
                          ? 'bg-emerald-950/60 text-emerald-400 border-emerald-800/60'
                          : task.status === 'processing'
                          ? 'bg-cyan-950/60 text-cyan-400 border-cyan-800/60 animate-pulse'
                          : 'bg-slate-900 text-slate-400 border-slate-800'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-200 truncate">
                        {meta.title}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {meta.desc}
                      </div>
                    </div>
                  </div>

                  <div className="shrink-0 text-right ml-2">
                    <span className="text-xs font-mono font-bold text-white mr-2">
                      {progress}%
                    </span>
                    {getStatusBadge(isCompleted ? 'completed' : task.status)}
                  </div>
                </div>

                {/* Subtask Mini Progress Bar */}
                <div className="w-full bg-slate-900 rounded-full h-1.5 overflow-hidden mt-2 border border-slate-800/60">
                  <div
                    className={`h-full transition-all duration-300 rounded-full ${
                      isCompleted
                        ? 'bg-emerald-500'
                        : task.status === 'processing'
                        ? 'bg-cyan-400 animate-pulse'
                        : 'bg-slate-700'
                    }`}
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
