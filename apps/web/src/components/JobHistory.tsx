'use client';

import React, { useEffect, useState } from 'react';
import { History, RefreshCw, ExternalLink, Clock, CheckCircle2, AlertTriangle, PlayCircle, Copy, Check } from 'lucide-react';
import { JobDetail, JobStatus } from '../types';

interface JobHistoryProps {
  currentJobId: string | null;
  onSelectJob: (jobId: string, filename?: string) => void;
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
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2.5 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" />
            COMPLETED
          </span>
        );
      case 'processing':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-cyan-400 bg-cyan-950/80 border border-cyan-800/80 px-2.5 py-0.5 rounded-full animate-pulse">
            <PlayCircle className="w-3 h-3" />
            PROCESSING
          </span>
        );
      case 'failed':
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-rose-400 bg-rose-950/80 border border-rose-800/80 px-2.5 py-0.5 rounded-full">
            <AlertTriangle className="w-3 h-3" />
            FAILED
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400 bg-slate-900 border border-slate-800 px-2.5 py-0.5 rounded-full">
            <Clock className="w-3 h-3" />
            PENDING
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
    <div className="bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-all rounded-2xl p-6 shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-800/60 text-cyan-400">
              <History className="w-4 h-4" />
            </div>
            Job Audit Trail
          </h2>
          <p className="text-slate-400 text-xs mt-1">
            PostgreSQL immutable audit trail with real-time derived DAG completion state.
          </p>
        </div>

        <button
          onClick={fetchJobs}
          className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-all shadow-sm"
          title="Refresh Audit Trail"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-cyan-400' : ''}`} />
        </button>
      </div>

      {jobs.length === 0 ? (
        <div className="p-8 border border-dashed border-slate-800 rounded-xl text-center text-xs text-slate-500 font-mono">
          No previous processing jobs recorded yet.
        </div>
      ) : (
        <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
          {jobs.map((job) => {
            const isSelected = currentJobId === job.id;
            const filename = cleanFilename(job.sourceKey);

            return (
              <div
                key={job.id}
                onClick={() => onSelectJob(job.id, filename)}
                className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-4 ${
                  isSelected
                    ? 'bg-cyan-950/30 border-cyan-500/50 shadow-md shadow-cyan-500/5 ring-1 ring-cyan-500/30'
                    : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700 hover:bg-slate-900/40'
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium text-slate-200 truncate max-w-[200px]" title={filename}>
                      {filename}
                    </span>
                    {isSelected && (
                      <span className="text-[10px] bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 px-1.5 py-0.2 rounded font-mono">
                        Active
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 font-mono">
                    <button
                      onClick={(e) => copyJobId(e, job.id)}
                      className="hover:text-slate-300 flex items-center gap-1 transition-colors"
                      title="Copy Job ID"
                    >
                      <span>{job.id.slice(0, 8)}...{job.id.slice(-4)}</span>
                      {copiedId === job.id ? (
                        <Check className="w-2.5 h-2.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-2.5 h-2.5 text-slate-500" />
                      )}
                    </button>
                    <span>·</span>
                    <span>{formatTimeAgo(job.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  {getStatusBadge(job.status)}
                  <ExternalLink className="w-3.5 h-3.5 text-slate-500 group-hover:text-slate-300" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
