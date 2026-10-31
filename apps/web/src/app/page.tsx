'use client';

import React, { useState } from 'react';
import { UploadCloud, Play, CheckCircle2, Clock, AlertTriangle } from 'lucide-react';

export default function DashboardPage() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);

  return (
    <main className="max-w-6xl mx-auto px-6 py-10 space-y-8">
      {/* Header */}
      <header className="border-b border-slate-800 pb-6 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-3">
            <span className="w-4 h-4 rounded-full bg-cyan-500 animate-pulse inline-block" />
            Rendrift
          </h1>
          <p className="text-slate-400 mt-1 text-sm">
            Distributed Media Processing Pipeline · Event-Driven Architecture
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-md text-emerald-400">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          SERVICES RUNNING
        </div>
      </header>

      {/* Grid: Upload & Realtime Pipeline */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* Upload Card */}
        <section className="md:col-span-1 bg-slate-900/60 border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-200 mb-2">Ingest Media</h2>
            <p className="text-slate-400 text-xs mb-6">
              Video is streamed directly to MinIO storage via piped <code className="text-cyan-400">io.Copy</code>.
            </p>

            <label className="border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer transition-colors bg-slate-950/40">
              <UploadCloud className="w-10 h-10 text-slate-400 mb-2" />
              <span className="text-sm font-medium text-slate-300">
                {selectedFile ? selectedFile.name : 'Choose a video to process'}
              </span>
              <span className="text-xs text-slate-500 mt-1">MP4, MOV, MKV up to 5GB</span>
              <input
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>

          <button
            disabled={!selectedFile}
            className="w-full mt-6 py-2.5 px-4 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 disabled:pointer-events-none text-white rounded-lg font-medium text-sm transition-all"
          >
            Start Processing Pipeline
          </button>
        </section>

        {/* Task DAG & Live SSE Monitor */}
        <section className="md:col-span-2 bg-slate-900/60 border border-slate-800 rounded-xl p-6">
          <h2 className="text-lg font-semibold text-slate-200 mb-2">Active Task DAG</h2>
          <p className="text-slate-400 text-xs mb-6">
            Derived states streamed via Server-Sent Events (SSE). No database polling.
          </p>

          <div className="space-y-3 font-mono text-xs">
            {[
              { name: 'Transcode 1080p', status: 'Queued', pct: 0 },
              { name: 'Transcode 720p', status: 'Queued', pct: 0 },
              { name: 'Transcode 480p', status: 'Queued', pct: 0 },
              { name: 'Transcode 360p', status: 'Queued', pct: 0 },
              { name: 'Thumbnail Scoring (OpenCV Sidecar)', status: 'Pending', pct: 0 },
              { name: 'HLS Packager (Fan-in)', status: 'Pending', pct: 0 },
            ].map((task) => (
              <div
                key={task.name}
                className="bg-slate-950/60 border border-slate-800/80 rounded-lg p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  <Clock className="w-4 h-4 text-slate-500" />
                  <span className="text-slate-300 font-medium">{task.name}</span>
                </div>
                <div className="flex items-center gap-4">
                  <span className="text-slate-400 text-[11px]">{task.status}</span>
                  <div className="w-24 bg-slate-800 h-2 rounded-full overflow-hidden">
                    <div
                      className="bg-cyan-500 h-full transition-all duration-300"
                      style={{ width: `${task.pct}%` }}
                    />
                  </div>
                  <span className="text-slate-400 w-8 text-right">{task.pct}%</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </main>
  );
}
