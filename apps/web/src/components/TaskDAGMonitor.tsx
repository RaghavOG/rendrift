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
} from 'lucide-react';

interface TaskDAGMonitorProps {
  jobId: string | null;
  tasks: TaskState[];
  jobStatus: JobStatus;
  overallProgress: number;
  isConnected: boolean;
  onRetry?: () => void;
}

const TASK_META: Record<
  TaskType,
  { title: string; desc: string; stagePill: { label: string; bg: string; text: string } }
> = {
  transcode_1080p: {
    title: 'Transcode 1080p (FHD)',
    desc: 'H.264 high profile · 1920x1080 · 5000 kbps',
    stagePill: { label: 'Editing', bg: 'bg-timeline-edit', text: 'text-ink' },
  },
  transcode_720p: {
    title: 'Transcode 720p (HD)',
    desc: 'H.264 main profile · 1280x720 · 2800 kbps',
    stagePill: { label: 'Editing', bg: 'bg-timeline-edit', text: 'text-ink' },
  },
  transcode_480p: {
    title: 'Transcode 480p (SD)',
    desc: 'H.264 baseline · 854x480 · 1400 kbps',
    stagePill: { label: 'Editing', bg: 'bg-timeline-edit', text: 'text-ink' },
  },
  transcode_360p: {
    title: 'Transcode 360p (Mobile)',
    desc: 'H.264 baseline · 640x360 · 800 kbps',
    stagePill: { label: 'Editing', bg: 'bg-timeline-edit', text: 'text-ink' },
  },
  thumbnail: {
    title: 'AI Smart Thumbnail Gallery',
    desc: 'Keyframe extraction · Laplacian variance scoring',
    stagePill: { label: 'Grepping', bg: 'bg-timeline-grep', text: 'text-ink' },
  },
  hls_package: {
    title: 'HLS Master Packager (Fan-in)',
    desc: 'master.m3u8 playlist · multi-variant fMP4 manifest',
    stagePill: { label: 'Done', bg: 'bg-timeline-done', text: 'text-white' },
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
  const isAllComplete = jobStatus === 'completed' || (tasks.length > 0 && tasks.every((t) => t.status === 'completed'));
  const displayProgress = isAllComplete ? 100 : overallProgress;

  const renderTimelinePill = (status: JobStatus, defaultStage: { label: string; bg: string; text: string }) => {
    if (status === 'completed') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-pill bg-timeline-done text-white text-[11px] font-semibold uppercase tracking-caption">
          Done
        </span>
      );
    }
    if (status === 'processing') {
      return (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-pill ${defaultStage.bg} ${defaultStage.text} text-[11px] font-semibold uppercase tracking-caption animate-pulse`}>
          {defaultStage.label}
        </span>
      );
    }
    if (status === 'failed') {
      return (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-pill bg-semantic-error/15 text-semantic-error border border-semantic-error/30 text-[11px] font-semibold uppercase tracking-caption">
          Failed
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-0.5 rounded-pill bg-canvas-soft border border-hairline text-muted text-[11px] font-semibold uppercase tracking-caption">
        Queued
      </span>
    );
  };

  return (
    <div className="bg-surface-card border border-hairline rounded-lg p-6 flex flex-col justify-between">
      <div>
        {/* Header with SSE Connection Indicator */}
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="text-[18px] font-semibold text-ink flex items-center gap-2">
              <Layers className="w-4 h-4 text-primary" />
              Task DAG State Machine
            </h2>
            <p className="text-body text-[13px] mt-0.5">
              Derived job state streamed via Server-Sent Events (SSE). Zero database polling loops.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {jobId && (
              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-caption px-3 py-1 rounded-pill border ${
                  isAllComplete
                    ? 'bg-timeline-done text-white border-transparent'
                    : isConnected
                    ? 'bg-timeline-thinking text-ink border-transparent'
                    : 'bg-canvas-soft text-muted border-hairline'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    isAllComplete ? 'bg-white' : isConnected ? 'bg-ink animate-pulse' : 'bg-muted'
                  }`}
                />
                {isAllComplete ? 'DAG Done' : isConnected ? 'SSE Live' : 'Connecting'}
              </span>
            )}
            {onRetry && (
              <button
                onClick={onRetry}
                className="px-2.5 py-1 text-[12px] font-medium rounded-md bg-surface-card hover:bg-canvas-soft text-ink border border-hairline transition-colors flex items-center gap-1"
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
          <div className="p-4 bg-canvas-soft border border-hairline rounded-md mb-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] font-mono">
              <div className="flex items-center gap-2">
                <span className="text-muted">Job ID:</span>
                <span className="text-ink font-medium select-all">{jobId}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-body">Overall:</span>
                <span className="text-ink font-semibold">{displayProgress}%</span>
                {renderTimelinePill(isAllComplete ? 'completed' : jobStatus, {
                  label: 'Thinking',
                  bg: 'bg-timeline-thinking',
                  text: 'text-ink',
                })}
              </div>
            </div>

            {/* Clean Editorial Progress Bar */}
            <div className="w-full bg-hairline-soft rounded-pill h-1.5 overflow-hidden border border-hairline">
              <div
                className={`h-full transition-all duration-500 rounded-pill ${
                  isAllComplete ? 'bg-timeline-done' : 'bg-primary'
                }`}
                style={{ width: `${displayProgress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="p-8 border border-dashed border-hairline-strong rounded-md text-center text-[12px] text-muted font-mono mb-6">
            Select a job or ingest a video to view real-time DAG execution.
          </div>
        )}

        {/* Task Nodes Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {tasks.map((task) => {
            const meta = TASK_META[task.type];
            const isCompleted = isAllComplete || task.status === 'completed';
            const progress = isCompleted ? 100 : task.progress;

            return (
              <div
                key={task.type}
                className={`p-3.5 rounded-md border transition-colors ${
                  isCompleted
                    ? 'bg-surface-card border-hairline'
                    : task.status === 'processing'
                    ? 'bg-canvas-soft border-hairline-strong'
                    : 'bg-surface-card border-hairline'
                }`}
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="min-w-0 pr-2">
                    <div className="text-[13px] font-semibold text-ink truncate">
                      {meta.title}
                    </div>
                    <div className="text-[11px] text-body truncate mt-0.5 font-mono">
                      {meta.desc}
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2 text-right">
                    <span className="text-[12px] font-mono font-medium text-ink">
                      {progress}%
                    </span>
                    {renderTimelinePill(isCompleted ? 'completed' : task.status, meta.stagePill)}
                  </div>
                </div>

                {/* Subtask Mini Progress Bar */}
                <div className="w-full bg-hairline-soft rounded-pill h-1 overflow-hidden mt-2">
                  <div
                    className={`h-full transition-all duration-300 rounded-pill ${
                      isCompleted
                        ? 'bg-timeline-done'
                        : task.status === 'processing'
                        ? 'bg-primary'
                        : 'bg-hairline'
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
