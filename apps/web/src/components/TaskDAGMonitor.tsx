'use client';

import React from 'react';
import { TaskState, JobStatus, TaskType } from '../types';
import { CheckCircle2, Clock, AlertTriangle, PlayCircle, Layers, Cpu, Image as ImageIcon } from 'lucide-react';

interface TaskDAGMonitorProps {
  jobId: string | null;
  tasks: TaskState[];
  jobStatus: JobStatus;
  overallProgress: number;
  isConnected: boolean;
}

const TASK_META: Record<TaskType, { title: string; desc: string; icon: any }> = {
  transcode_1080p: {
    title: 'Transcode 1080p (FHD)',
    desc: 'H.264 high profile · 1920x1080 · 5000 kbps',
    icon: Cpu,
  },
  transcode_720p: {
    title: 'Transcode 720p (HD)',
    desc: 'H.264 main profile · 1280x720 · 2800 kbps',
    icon: Cpu,
  },
  transcode_480p: {
    title: 'Transcode 480p (SD)',
    desc: 'H.264 baseline · 854x480 · 1400 kbps',
    icon: Cpu,
  },
  transcode_360p: {
    title: 'Transcode 360p (Mobile)',
    desc: 'H.264 baseline · 640x360 · 800 kbps',
    icon: Cpu,
  },
  thumbnail: {
    title: 'Thumbnail Worker (OpenCV Sidecar)',
    desc: 'Frame extraction at 1fps · Laplacian variance scoring',
    icon: ImageIcon,
  },
  hls_package: {
    title: 'HLS Packager (Fan-in)',
    desc: 'master.m3u8 · 6s .ts chunks · variant playlists',
    icon: Layers,
  },
};

export function TaskDAGMonitor({
  jobId,
  tasks,
  jobStatus,
  overallProgress,
  isConnected,
}: TaskDAGMonitorProps) {
  const getStatusBadge = (status: JobStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 bg-emerald-950/60 border border-emerald-800/60 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            COMPLETED
          </span>
        );
      case 'processing':
        return (
          <span className="flex items-center gap-1.5 text-[11px] font-mono text-cyan-400 bg-cyan-950/60 border border-cyan-800/60 px-2.5 py-0.5 rounded-full animate-pulse">
            <PlayCircle className="w-3 h-3" />
            PROCESSING
          </span>
        );
      case 'failed':
        return (
          <span className="flex items-center gap-1.5 text-[11px] font-mono text-red-400 bg-red-950/60 border border-red-800/60 px-2.5 py-0.5 rounded-full">
            <AlertTriangle className="w-3 h-3" />
            FAILED
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 text-[11px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded-full">
            <Clock className="w-3 h-3" />
            PENDING
          </span>
        );
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
      <div>
        {/* Header with SSE Connection Indicator */}
        <div className="flex items-center justify-between mb-2">
          <div>
            <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
              <Layers className="w-5 h-5 text-cyan-400" />
              Task DAG State Machine
            </h2>
            <p className="text-slate-400 text-xs">
              Derived job state streamed via Server-Sent Events (SSE). No DB polling.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {jobId && (
              <span
                className={`flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-md border ${
                  isConnected
                    ? 'bg-emerald-950/50 text-emerald-400 border-emerald-800/50'
                    : 'bg-amber-950/50 text-amber-400 border-amber-800/50'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isConnected ? 'bg-emerald-400 animate-ping' : 'bg-amber-400'
                  }`}
                />
                {isConnected ? 'LIVE SSE' : 'CONNECTING'}
              </span>
            )}
          </div>
        </div>

        {/* Job ID info banner */}
        {jobId ? (
          <div className="my-4 p-3 bg-slate-950/80 border border-slate-800/80 rounded-lg flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-mono">Job ID:</span>
              <span className="text-cyan-400 font-mono font-medium">{jobId}</span>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-slate-400">
                Overall: <strong className="text-slate-100">{overallProgress}%</strong>
              </span>
              {getStatusBadge(jobStatus)}
            </div>
          </div>
        ) : (
          <div className="my-4 p-3 bg-slate-950/40 border border-dashed border-slate-800 rounded-lg text-xs text-slate-500 text-center">
            Upload a video to initiate the DAG and stream real-time task progress.
          </div>
        )}

        {/* Task Nodes Grid */}
        <div className="space-y-3 mt-4">
          {tasks.map((task) => {
            const meta = TASK_META[task.type] || {
              title: task.type,
              desc: 'Pipeline task',
              icon: Cpu,
            };
            const Icon = meta.icon;

            return (
              <div
                key={task.type}
                className="bg-slate-950/50 border border-slate-800/80 rounded-lg p-3.5 transition-all hover:border-slate-700"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-slate-900 rounded-lg border border-slate-800 text-slate-400">
                      <Icon className="w-4 h-4 text-cyan-400" />
                    </div>
                    <div>
                      <div className="text-xs font-medium text-slate-200">{meta.title}</div>
                      <div className="text-[11px] text-slate-500 font-mono">{meta.desc}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-medium text-slate-300 w-10 text-right">
                      {task.progress}%
                    </span>
                    {getStatusBadge(task.status)}
                  </div>
                </div>

                {/* Progress bar */}
                <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      task.status === 'completed'
                        ? 'bg-emerald-500'
                        : task.status === 'failed'
                        ? 'bg-red-500'
                        : 'bg-cyan-500'
                    }`}
                    style={{ width: `${task.progress}%` }}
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
