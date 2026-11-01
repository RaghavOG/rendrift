'use client';

import React from 'react';
import { WorkerFleetStatus } from '../../components/WorkerFleetStatus';
import { JobHistory } from '../../components/JobHistory';
import { Server, Activity, ShieldCheck } from 'lucide-react';

export default function FleetPage() {
  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Fleet Hero Banner */}
      <div className="rounded-2xl bg-slate-900/40 border border-slate-800 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-950/80 border border-emerald-800/60 text-emerald-400 text-xs font-semibold mb-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Distributed Cluster Telemetry</span>
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Transcode Fleet Nodes & Worker Heartbeats
          </h1>
          <p className="text-xs text-slate-400 mt-1 max-w-xl">
            Real-time node discovery monitored via Redis TTL keys (30s timeout). Automatically reassigns stalled DAG nodes upon worker termination.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-center min-w-[100px]">
            <div className="text-lg font-bold text-cyan-400 font-mono">4</div>
            <div className="text-[10px] text-slate-500 uppercase font-mono">Active Nodes</div>
          </div>
          <div className="p-3 bg-slate-950 border border-slate-800 rounded-xl text-center min-w-[100px]">
            <div className="text-lg font-bold text-emerald-400 font-mono">100%</div>
            <div className="text-[10px] text-slate-500 uppercase font-mono">Uptime</div>
          </div>
        </div>
      </div>

      {/* Grid: Worker Fleet Health & Job History Audit */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <WorkerFleetStatus />
        <JobHistory />
      </section>
    </div>
  );
}
