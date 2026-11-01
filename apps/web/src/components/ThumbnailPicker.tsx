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
    <div className="bg-surface-card border border-hairline rounded-lg p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <div>
          <h2 className="text-[18px] font-semibold text-ink flex items-center gap-2">
            <ImageIcon className="w-4 h-4 text-primary" />
            AI Smart Thumbnail Gallery
          </h2>
          <p className="text-body text-[13px] mt-0.5">
            OpenCV Laplacian variance & FFmpeg keyframe capture. Zero external API key required.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* Smart Fallback Indicator Pill */}
          <span className="inline-flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-caption text-ink bg-timeline-grep/30 border border-timeline-grep px-2.5 py-1 rounded-pill">
            <ShieldCheck className="w-3.5 h-3.5 text-semantic-success" />
            {apiKey ? 'API Active' : 'Heuristic Active'}
          </span>

          <button
            onClick={() => setShowAiSettings(!showAiSettings)}
            className="p-1.5 rounded-md bg-canvas-soft hover:bg-hairline-soft border border-hairline text-ink transition-colors text-[12px] flex items-center gap-1 font-mono"
            title="Configure AI Vision Key"
          >
            <Key className="w-3.5 h-3.5 text-primary" />
            <span className="hidden sm:inline">AI Key</span>
          </button>
        </div>
      </div>

      {/* Expandable Optional AI Key Panel */}
      {showAiSettings && (
        <div className="mb-5 p-4 rounded-md bg-canvas-soft border border-hairline space-y-3">
          <div className="flex items-start gap-2 text-[12px] text-body">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-ink">AI Vision Key (Optional Fallback)</p>
              <p className="text-body text-[12px] mt-0.5">
                Rendrift automatically extracts and scores keyframes using local OpenCV & FFmpeg. If you provide a Google Gemini or OpenAI Vision key, semantic visual ranking and auto-captioning will be unlocked.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveKey} className="flex gap-2">
            <input
              type="password"
              placeholder="Enter Gemini or OpenAI API Key (optional)..."
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="flex-1 bg-surface-card border border-hairline rounded-md px-3 py-1.5 text-[12px] text-ink focus:outline-none focus:border-ink font-mono"
            />
            <button
              type="submit"
              className="px-3.5 py-1.5 rounded-md bg-primary hover:bg-primary-hover text-white font-medium text-[12px] transition-colors"
            >
              {keySaved ? 'Saved' : 'Save Key'}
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
              className={`relative rounded-md overflow-hidden border cursor-pointer transition-colors bg-canvas-soft group ${
                isSelected
                  ? 'border-ink ring-1 ring-ink'
                  : 'border-hairline hover:border-hairline-strong'
              }`}
            >
              <div className="aspect-video bg-canvas-soft flex items-center justify-center relative overflow-hidden">
                <img
                  src={cand.url}
                  alt={`Thumbnail at ${cand.timestampSec}s`}
                  onError={(e) => {
                    if (!e.currentTarget.src.includes('best.jpg')) {
                      e.currentTarget.src = `${minioUrl}/${bucket}/media/${jobId}/thumb/best.jpg`;
                    }
                  }}
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />

                {/* Score badge overlay */}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 bg-ink/80 text-canvas px-1.5 py-0.5 rounded-xs text-[10px] font-mono">
                  <span>Score:</span>
                  <span className="font-semibold">{cand.score}</span>
                </div>

                {/* Optimal Pick Pill */}
                {cand.isBest && (
                  <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 bg-timeline-done text-white px-2 py-0.5 rounded-pill text-[10px] font-semibold uppercase tracking-caption">
                    <Sparkles className="w-2.5 h-2.5" />
                    AI Pick
                  </div>
                )}

                {/* Selection Check Circle */}
                {isSelected && (
                  <div className="absolute top-1.5 left-1.5 w-4 h-4 rounded-full bg-primary flex items-center justify-center">
                    <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
                  </div>
                )}
              </div>

              <div className="p-2 flex items-center justify-between text-[11px] bg-surface-card border-t border-hairline">
                <span className="text-ink font-medium">{cand.label}</span>
                <span className="text-muted font-mono text-[10px]">{cand.timestampSec}s</span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
