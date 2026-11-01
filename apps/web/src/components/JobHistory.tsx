'use client';

import React, { useEffect, useState } from 'react';
import { History, RefreshCw, ExternalLink, Clock, CheckCircle2, AlertTriangle, PlayCircle, Copy, Check } from 'lucide-react';
import { JobDetail, JobStatus } from '../types';

interface JobHistoryProps {
  currentJobId?: string | null;
  onSelectJob?: (jobId: string, filename?: string) => void;
}

export function JobHistory({ currentJobId, onSelectJob }: JobHistoryProps) {
  const [jobs, setJobs] = useState<JobDetail[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
      const res = await fetch(`${apiUrl}/api/v1/jobs?limit=10`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        setJobs(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      console.warn('Failed to fetch job history:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [currentJobId]);

  const copyJobId = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const getStatusBadge = (status: JobStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-caption text-ink bg-timeline-grep/30 border border-timeline-grep px-2 py-0.5 rounded-pill">
            <CheckCircle2 className="w-3 h-3 text-semantic-success" />
            Done
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-caption text-ink bg-timeline-thinking/40 border border-timeline-thinking px-2 py-0.5 rounded-pill animate-pulse">
            <PlayCircle className="w-3 h-3 text-primary" />
            Active
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-caption text-semantic-error bg-semantic-error/10 border border-semantic-error/20 px-2 py-0.5 rounded-pill">
            <AlertTriangle className="w-3 h-3" />
            Failed
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[11px] font-mono uppercase tracking-caption text-muted bg-canvas-soft border border-hairline px-2 py-0.5 rounded-pill">
            <Clock className="w-3 h-3" />
            Queued
          </span>
        );
    }
  };

  const cleanFilename = (sourceKey: string) => {
    if (!sourceKey) return 'Unknown Video';
    const parts = sourceKey.split('/');
    return parts[parts.length - 1] || sourceKey;
  };

  const formatTimeAgo = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
      if (diffSec < 60) return `${diffSec}s ago`;
      const diffMin = Math.floor(diffSec / 60);
      if (diffMin < 60) return `${diffMin}m ago`;
      const diffHours = Math.floor(diffMin / 60);
      return `${diffHours}h ago`;
    } catch {
      return dateStr;
    }
  };

  return (
    <div className="bg-surface-card border border-hairline rounded-lg p-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-[16px] font-semibold text-ink flex items-center gap-2">
            <History className="w-4 h-4 text-primary" />
            Job Audit Trail
          </h2>
          <p className="text-body text-[13px] mt-0.5">
            PostgreSQL immutable audit trail with real-time derived DAG completion state.
          </p>
        </div>

        <button
          onClick={fetchJobs}
          className="p-1.5 rounded-md bg-canvas-soft hover:bg-hairline-soft border border-hairline text-ink transition-colors"
          title="Refresh Audit Trail"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-primary' : ''}`} />
        </button>
      </div>

      {jobs.length === 0 ? (
        <div className="p-8 border border-dashed border-hairline-strong rounded-md text-center text-[12px] text-muted font-mono">
          No previous processing jobs recorded yet.
        </div>
      ) : (
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {jobs.map((job) => {
            const isSelected = currentJobId === job.id;
            const filename = cleanFilename(job.sourceKey);

            return (
              <div
                key={job.id}
                onClick={() => {
                  if (onSelectJob) {
                    onSelectJob(job.id, filename);
                  }
                }}
                className={`p-3 rounded-md border transition-colors cursor-pointer flex items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-canvas-soft border-ink'
                    : 'bg-surface-card border-hairline hover:border-hairline-strong'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-[13px] font-medium text-ink truncate max-w-[200px]" title={filename}>
                      {filename}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] bg-ink text-canvas px-1.5 py-0.2 rounded-xs font-mono uppercase">
                        Selected
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-muted font-mono">
                    <button
                      onClick={(e) => copyJobId(e, job.id)}
                      className="hover:text-ink flex items-center gap-1 transition-colors"
                      title="Copy Job ID"
                    >
                      <span>{job.id.slice(0, 8)}...{job.id.slice(-4)}</span>
                      {copiedId === job.id ? (
                        <Check className="w-2.5 h-2.5 text-semantic-success" />
                      ) : (
                        <Copy className="w-2.5 h-2.5 text-muted" />
                      )}
                    </button>
                    <span>·</span>
                    <span>{formatTimeAgo(job.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {getStatusBadge(job.status)}
                  <ExternalLink className="w-3.5 h-3.5 text-muted hover:text-ink" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
