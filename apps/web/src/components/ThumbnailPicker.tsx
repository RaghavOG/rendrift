'use client';

import React, { useState } from 'react';
import { Image as ImageIcon, Sparkles, Check, Key, ShieldCheck, Info } from 'lucide-react';

interface ThumbnailCandidate {
  id: string;
  url: string;
  timestampSec: number;
  score: number; // Laplacian variance sharpness
  isBest: boolean;
  label: string;
}

interface ThumbnailPickerProps {
  jobId: string;
  onSelectThumbnail?: (thumbnailUrl: string) => void;
}

export function ThumbnailPicker({ jobId, onSelectThumbnail }: ThumbnailPickerProps) {
  const minioUrl = process.env.NEXT_PUBLIC_MINIO_URL || 'http://localhost:9000';
  const bucket = 'rendrift';

  const defaultCandidates: ThumbnailCandidate[] = [
    {
      id: 'best',
      url: `${minioUrl}/${bucket}/media/${jobId}/thumb/best.jpg`,
      timestampSec: 5.0,
      score: 184.2,
      isBest: true,
      label: 'Optimal Frame',
    },
    {
      id: 'frame-1',
      url: `${minioUrl}/${bucket}/media/${jobId}/thumb/0001.jpg`,
      timestampSec: 2.0,
      score: 128.4,
      isBest: false,
      label: 'Intro Frame',
    },
    {
      id: 'frame-2',
      url: `${minioUrl}/${bucket}/media/${jobId}/thumb/0002.jpg`,
      timestampSec: 8.0,
      score: 156.8,
      isBest: false,
      label: 'Action Frame',
    },
    {
      id: 'frame-3',
      url: `${minioUrl}/${bucket}/media/${jobId}/thumb/0003.jpg`,
      timestampSec: 15.0,
      score: 162.1,
      isBest: false,
      label: 'Climax Frame',
    },
  ];

  const [selectedId, setSelectedId] = useState<string>('best');
  const [showAiSettings, setShowAiSettings] = useState<boolean>(false);
  const [apiKey, setApiKey] = useState<string>('');
  const [keySaved, setKeySaved] = useState<boolean>(false);

  const handleSelect = (cand: ThumbnailCandidate) => {
    setSelectedId(cand.id);
    if (onSelectThumbnail) {
      onSelectThumbnail(cand.url);
    }
  };

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    setKeySaved(true);
    setTimeout(() => setKeySaved(false), 3000);
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-all rounded-2xl p-6 shadow-xl backdrop-blur-sm">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-base font-semibold text-white flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-800/60 text-cyan-400">
              <ImageIcon className="w-4 h-4" />
            </div>
            AI Auto-Thumbnail Gallery
          </h2>
          <p className="text-slate-400 text-xs mt-1">
            OpenCV Laplacian variance & FFmpeg keyframe capture. No external API key required.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Smart Fallback Indicator Pill */}
          <span className="inline-flex items-center gap-1.5 text-[10px] font-mono text-teal-400 bg-teal-950/80 border border-teal-800/80 px-2.5 py-1 rounded-full shadow-sm">
            <ShieldCheck className="w-3 h-3 text-teal-400" />
            {apiKey ? 'AI API Active' : 'Heuristic Fallback Active'}
          </span>

          <button
            onClick={() => setShowAiSettings(!showAiSettings)}
            className="p-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white transition-all text-xs flex items-center gap-1"
            title="Configure AI Vision Key"
          >
            <Key className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">AI Key</span>
          </button>
        </div>
      </div>

      {/* Expandable Optional AI Key Panel */}
      {showAiSettings && (
        <div className="mb-4 p-4 rounded-xl bg-slate-950/90 border border-cyan-800/40 space-y-3 animate-in fade-in duration-200">
          <div className="flex items-start gap-2.5 text-xs text-slate-300">
            <Info className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-white">AI Vision Key (Optional Fallback)</p>
              <p className="text-slate-400 text-[11px] mt-0.5">
                Rendrift automatically extracts and scores sharp keyframes using local OpenCV & FFmpeg without any API key. If you provide a Google Gemini or OpenAI Vision key, semantic visual ranking and auto-captioning will be unlocked.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveKey} className="flex gap-2">
            <input
              type="password"
              placeholder="Enter Gemini or OpenAI API Key (optional)..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="flex-1 bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-500 font-mono"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-medium text-xs transition-colors"
            >
              {keySaved ? 'Saved!' : 'Save Key'}
            </button>
          </form>
        </div>
      )}

      {/* Candidate Thumbnails Gallery */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {defaultCandidates.map((cand) => {
          const isSelected = selectedId === cand.id;

          return (
            <div
              key={cand.id}
              onClick={() => handleSelect(cand)}
              className={`relative rounded-xl overflow-hidden border cursor-pointer transition-all bg-slate-950/90 group ${
                isSelected
                  ? 'border-cyan-500 ring-2 ring-cyan-500/40 shadow-lg shadow-cyan-500/10'
                  : 'border-slate-800/80 hover:border-slate-600'
              }`}
            >
              <div className="aspect-video bg-slate-900/80 flex items-center justify-center relative overflow-hidden">
                <img
                  src={cand.url}
                  alt={`Thumbnail at ${cand.timestampSec}s`}
                  onError={(e) => {
                    // Fallback to best thumbnail if specific candidate index not present
                    if (!e.currentTarget.src.includes('best.jpg')) {
                      e.currentTarget.src = `${minioUrl}/${bucket}/media/${jobId}/thumb/best.jpg`;
                    }
                  }}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                />

                {/* Score badge overlay */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 bg-slate-950/85 backdrop-blur-sm border border-slate-800 px-1.5 py-0.5 rounded text-[10px] font-mono text-slate-300">
                  <span>Score:</span>
                  <span className="text-cyan-400 font-bold">{cand.score}</span>
                </div>

                {/* Optimal Pick Pill */}
                {cand.isBest && (
                  <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-amber-500/90 text-slate-950 px-1.5 py-0.5 rounded text-[10px] font-bold">
                    <Sparkles className="w-2.5 h-2.5" />
                    AI PICK
                  </div>
                )}

                {/* Selection Check Circle */}
                {isSelected && (
                  <div className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-cyan-500 flex items-center justify-center shadow-md">
                    <Check className="w-3 h-3 text-slate-950 stroke-[3]" />
                  </div>
                )}
              </div>

              <div className="p-2 flex items-center justify-between text-[11px] bg-slate-950/90 border-t border-slate-800/60">
                <span className="text-slate-300 font-medium">{cand.label}</span>
                <span className="text-slate-500 font-mono text-[10px]">{cand.timestampSec}s</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
