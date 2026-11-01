'use client';

import React from 'react';
import { WorkerFleetStatus } from '../../components/WorkerFleetStatus';
import { JobHistory } from '../../components/JobHistory';

export default function FleetPage() {
  return (
    <div className="space-y-8">
      {/* Fleet Hero Banner */}
      <div className="bg-surface-card border border-hairline rounded-lg p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-pill bg-timeline-grep/30 border border-timeline-grep text-ink text-[11px] font-mono uppercase tracking-caption font-semibold mb-3">
            <span className="w-1.5 h-1.5 rounded-full bg-semantic-success" />
            <span>Distributed Cluster Telemetry</span>
          </div>
          <h1 className="text-[26px] font-normal tracking-display-md text-ink font-display">
            Transcode Fleet Nodes & Worker Heartbeats
          </h1>
          <p className="text-[13px] text-body mt-1 max-w-xl">
            Real-time node discovery monitored via Redis TTL keys (30s timeout). Automatically reassigns stalled DAG nodes upon worker termination.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="p-3 bg-canvas-soft border border-hairline rounded-md text-center min-w-[100px]">
            <div className="text-[20px] font-mono font-medium text-ink">4</div>
            <div className="text-[10px] text-muted uppercase font-mono tracking-caption">Active Nodes</div>
          </div>
          <div className="p-3 bg-canvas-soft border border-hairline rounded-md text-center min-w-[100px]">
            <div className="text-[20px] font-mono font-medium text-semantic-success">100%</div>
            <div className="text-[10px] text-muted uppercase font-mono tracking-caption">Uptime</div>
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
