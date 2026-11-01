'use client';

import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  UploadCloud,
  FileVideo,
  CheckCircle,
  AlertCircle,
  Loader2,
  Zap,
  Globe,
  Lock,
  Sparkles,
} from 'lucide-react';

interface VideoUploaderProps {
  onUploadSuccess: (jobId: string, filename: string) => void;
}

export function VideoUploader({ onUploadSuccess }: VideoUploaderProps) {
  const { user, token } = useAuth();
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState<string>('');
  const [isPublic, setIsPublic] = useState<boolean>(true);
  const [priority, setPriority] = useState<number>(5);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFileSelected(e.target.files[0]);
    }
  };

  const handleFileSelected = (file: File) => {
    setErrorMessage(null);
    if (!file.type.startsWith('video/') && !file.name.match(/\.(mp4|mov|mkv|webm|avi)$/i)) {
      setErrorMessage('Please select a valid video file (MP4, MOV, MKV, WebM).');
      return;
    }
    setSelectedFile(file);
    const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ');
    setTitle(baseName.charAt(0).toUpperCase() + baseName.slice(1));
  };

  const handleUpload = () => {
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    const videoTitle = title.trim() || selectedFile.name;
    const uploadUrl = `${apiUrl}/api/v1/upload?priority=${priority}&title=${encodeURIComponent(videoTitle)}&isPublic=${isPublic}`;

    const formData = new FormData();
    formData.append('file', selectedFile);
    formData.append('title', videoTitle);
    formData.append('isPublic', isPublic ? 'true' : 'false');

    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);

    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    }

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        const pct = Math.round((e.loaded / e.total) * 100);
        setUploadProgress(pct);
      }
    };

    xhr.onload = () => {
      setUploading(false);
      if (xhr.status === 201 || xhr.status === 200) {
        try {
          const res = JSON.parse(xhr.responseText);
          onUploadSuccess(res.jobId, res.title || videoTitle);
          setSelectedFile(null);
          setTitle('');
          setUploadProgress(0);
        } catch {
          setErrorMessage('Failed to parse server response.');
        }
      } else {
        setErrorMessage(`Upload failed with status code: ${xhr.status}`);
      }
    };

    xhr.onerror = () => {
      setUploading(false);
      setErrorMessage('Network error during video upload.');
    };

    xhr.send(formData);
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  return (
    <div className="bg-slate-900/60 border border-slate-800/80 hover:border-slate-700/80 transition-all rounded-2xl p-6 shadow-xl backdrop-blur-sm flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-base font-semibold text-white flex items-center gap-2.5">
            <div className="p-1.5 rounded-lg bg-cyan-950/80 border border-cyan-800/60 text-cyan-400">
              <UploadCloud className="w-4 h-4" />
            </div>
            Ingest Source Video
          </h2>
          <span className="text-[10px] font-mono bg-cyan-950/80 text-cyan-400 border border-cyan-800/60 px-2 py-0.5 rounded-full">
            Zero-Buffer I/O
          </span>
        </div>
        <p className="text-slate-400 text-xs mb-4">
          Streams directly from your browser to MinIO via Go <code className="text-cyan-400 font-mono">io.Copy</code> pipe.
        </p>

        {/* Drag and Drop Zone */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center cursor-pointer transition-all ${
            dragActive
              ? 'border-cyan-400 bg-cyan-950/30 scale-[1.01]'
              : 'border-slate-800 hover:border-cyan-500/50 bg-slate-950/80 hover:bg-slate-950'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="video/*,.mp4,.mov,.mkv,.webm"
            className="hidden"
            onChange={handleFileChange}
          />

          {selectedFile ? (
            <div className="flex flex-col items-center text-center animate-in zoom-in-95 duration-150">
              <div className="w-11 h-11 rounded-xl bg-cyan-950/80 border border-cyan-800/60 flex items-center justify-center text-cyan-400 mb-2.5 shadow-lg shadow-cyan-500/10">
                <FileVideo className="w-6 h-6" />
              </div>
              <span className="text-sm font-semibold text-white truncate max-w-[220px]">
                {selectedFile.name}
              </span>
              <span className="text-xs font-mono text-cyan-400 mt-1">
                {formatFileSize(selectedFile.size)}
              </span>
              <span className="text-[11px] text-slate-500 mt-1.5">Click to choose another file</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-2">
              <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 mb-2.5 group-hover:text-cyan-400 transition-colors">
                <UploadCloud className="w-6 h-6" />
              </div>
              <span className="text-sm font-medium text-slate-200">
                Drag video here or click to browse
              </span>
              <span className="text-xs text-slate-500 mt-1">MP4, MOV, MKV up to 5GB</span>
            </div>
          )}
        </div>

        {/* Video Title Input (if file selected) */}
        {selectedFile && (
          <div className="mt-3.5 space-y-1 animate-in fade-in">
            <label className="block text-xs font-medium text-slate-300">Video Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Give your video a descriptive title..."
              className="w-full bg-slate-950/90 border border-slate-800 focus:border-cyan-500 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-600 outline-none transition-colors"
            />
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div className="mt-3 p-3 bg-rose-950/40 border border-rose-800/60 rounded-xl flex items-center gap-2 text-xs text-rose-300 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* SaaS Settings: Public Toggle & Priority */}
        <div className="mt-3.5 space-y-2">
          {/* Public Feed Toggle */}
          <div
            onClick={() => setIsPublic(!isPublic)}
            className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 px-3.5 py-2 rounded-xl text-xs cursor-pointer hover:border-slate-700 transition-colors"
          >
            <div className="flex items-center gap-2">
              {isPublic ? (
                <Globe className="w-3.5 h-3.5 text-cyan-400" />
              ) : (
                <Lock className="w-3.5 h-3.5 text-slate-400" />
              )}
              <div>
                <span className="font-medium text-slate-200">
                  {isPublic ? 'Public Video Showcase' : 'Private Stream'}
                </span>
                <p className="text-[10px] text-slate-500">
                  {isPublic ? 'Visible on public Explore feed' : 'Only accessible with direct ID'}
                </p>
              </div>
            </div>
            <div
              className={`w-8 h-4 rounded-full transition-colors relative ${
                isPublic ? 'bg-cyan-500' : 'bg-slate-800'
              }`}
            >
              <div
                className={`w-3 h-3 rounded-full bg-white absolute top-0.5 transition-transform ${
                  isPublic ? 'right-0.5' : 'left-0.5'
                }`}
              />
            </div>
          </div>

          {/* Priority Setting */}
          <div className="flex items-center justify-between bg-slate-950/80 border border-slate-800/80 px-3.5 py-2 rounded-xl text-xs">
            <span className="text-slate-400 font-medium">Queue Priority:</span>
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              className="bg-slate-900 border border-slate-700/80 text-slate-200 rounded-lg px-2 py-1 text-xs focus:outline-none focus:border-cyan-500 font-medium"
            >
              <option value={1}>1 - Highest (VIP Clip)</option>
              <option value={3}>3 - High</option>
              <option value={5}>5 - Normal (Default)</option>
              <option value={8}>8 - Low</option>
              <option value={10}>10 - Batch / Archive</option>
            </select>
          </div>
        </div>

        {/* Creator Identity attribution */}
        <div className="mt-3 px-1 text-[11px] text-slate-500 flex items-center justify-between">
          <span>Attribution:</span>
          <span className="text-cyan-400 font-medium">
            {user ? `${user.name} (${user.email})` : 'Anonymous Creator (Sign in to link)'}
          </span>
        </div>

        {/* Upload progress */}
        {uploading && (
          <div className="mt-3.5 space-y-1.5 animate-in fade-in">
            <div className="flex justify-between text-xs text-slate-400">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
                Streaming to MinIO...
              </span>
              <span className="font-mono text-cyan-400 font-bold">{uploadProgress}%</span>
            </div>
            <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
              <div
                className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full transition-all duration-150 rounded-full"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <button
        onClick={handleUpload}
        disabled={!selectedFile || uploading}
        className="w-full mt-5 py-3 px-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-[0.99]"
      >
        {uploading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Streaming Ingest...
          </>
        ) : (
          <>
            <Zap className="w-4 h-4 fill-current text-cyan-200" />
            Start Processing Pipeline
          </>
        )}
      </button>
    </div>
  );
}
