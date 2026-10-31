'use client';

import React, { useEffect, useState } from 'react';
import { History, RefreshCw, ExternalLink, Clock, CheckCircle2, AlertTriangle, PlayCircle } from 'lucide-react';
import { JobDetail, JobStatus } from '../types';

interface JobHistoryProps {
  currentJobId: string | null;
  onSelectJob: (jobId: string) => void;
}

export function JobHistory({ currentJobId, onSelectJob }: JobHistoryProps) {
  const [jobs, setJobs] = useState<JobDetail[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);

  const fetchJobs = async () => {
    setLoading(true);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
      const res = await fetch(`${apiUrl}/api/v1/jobs?limit=10`);
      if (res.ok) {
        const data = await res.json();
        setJobs(data || []);
      }
    } catch (err) {
      console.warn('Failed to fetch job history:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (e: React.MouseEvent, jobId: string) => {
    e.stopPropagation();
    setRetryingId(jobId);
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
      const res = await fetch(`${apiUrl}/api/v1/jobs/${jobId}/retry`, { method: 'POST' });
      if (res.ok) {
        onSelectJob(jobId);
        await fetchJobs();
      }
    } catch (err) {
      console.error('Failed to retry job:', err);
    } finally {
      setRetryingId(null);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, [currentJobId]);

  const getStatusIcon = (status: JobStatus) => {
    switch (status) {
      case 'completed':
        return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />;
      case 'processing':
        return <PlayCircle className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />;
      case 'failed':
        return <AlertTriangle className="w-3.5 h-3.5 text-red-400" />;
      default:
        return <Clock className="w-3.5 h-3.5 text-slate-500" />;
    }
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <History className="w-5 h-5 text-cyan-400" />
            Job Audit Trail
          </h2>
          <p className="text-slate-400 text-xs">
            Durable job records from PostgreSQL with derived DAG completion status.
          </p>
        </div>

        <button
          onClick={fetchJobs}
          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
          title="Refresh History"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {jobs.length === 0 ? (
        <div className="p-4 bg-slate-950/40 border border-dashed border-slate-800 rounded-lg text-xs text-slate-500 text-center">
          No previous processing jobs recorded yet.
        </div>
      ) : (
        <div className="space-y-2">
          {jobs.map((job) => {
            const isActive = currentJobId === job.id;

            return (
              <div
                key={job.id}
                onClick={() => onSelectJob(job.id)}
                className={`p-3 rounded-lg border text-xs cursor-pointer transition-all flex items-center justify-between ${
                  isActive
                    ? 'bg-cyan-950/20 border-cyan-500/60'
                    : 'bg-slate-950/60 border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center gap-3">
                  {getStatusIcon(job.status)}
                  <div>
                    <div className="font-mono font-medium text-slate-200 truncate max-w-xs">
                      {job.id}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      {new Date(job.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  {job.status === 'failed' && (
                    <button
                      onClick={(e) => handleRetry(e, job.id)}
                      disabled={retryingId === job.id}
                      className="px-2 py-0.5 bg-red-900/60 hover:bg-red-800 text-red-200 border border-red-700/60 rounded text-[10px] font-mono flex items-center gap-1 transition-colors"
                    >
                      <RefreshCw className={`w-3 h-3 ${retryingId === job.id ? 'animate-spin' : ''}`} />
                      Retry
                    </button>
                  )}
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-400">
                    Priority: {job.durationS || 5}
                  </span>
                  <span className="text-[10px] font-mono uppercase text-slate-400">
                    {job.status}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
