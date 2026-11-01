'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, FileVideo, CheckCircle, AlertCircle, Loader2, Zap, ArrowUpRight } from 'lucide-react';

interface VideoUploaderProps {
  onUploadSuccess: (jobId: string, filename: string) => void;
}

export function VideoUploader({ onUploadSuccess }: VideoUploaderProps) {
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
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
  };

  const handleUpload = () => {
    if (!selectedFile) return;

    setUploading(true);
    setUploadProgress(0);
    setErrorMessage(null);

    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    const uploadUrl = `${apiUrl}/api/v1/upload?priority=${priority}`;

    const formData = new FormData();
    formData.append('file', selectedFile);

    const xhr = new XMLHttpRequest();
    xhr.open('POST', uploadUrl, true);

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
          onUploadSuccess(res.jobId, selectedFile.name);
          setSelectedFile(null);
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
        <p className="text-slate-400 text-xs mb-5">
          Streams directly from your browser to MinIO via Go <code className="text-cyan-400 font-mono">io.Copy</code> pipe.
        </p>

        {/* Drag and Drop Zone */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center cursor-pointer transition-all ${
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
              <div className="w-12 h-12 rounded-xl bg-cyan-950/80 border border-cyan-800/60 flex items-center justify-center text-cyan-400 mb-3 shadow-lg shadow-cyan-500/10">
                <FileVideo className="w-6 h-6" />
              </div>
              <span className="text-sm font-semibold text-white truncate max-w-[220px]">
                {selectedFile.name}
              </span>
              <span className="text-xs font-mono text-cyan-400 mt-1">
                {formatFileSize(selectedFile.size)}
              </span>
              <span className="text-[11px] text-slate-500 mt-2">Click to replace file</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <div className="w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400 mb-3 group-hover:text-cyan-400 transition-colors">
                <UploadCloud className="w-6 h-6" />
              </div>
              <span className="text-sm font-medium text-slate-200">
                Drag video here or click to browse
              </span>
              <span className="text-xs text-slate-500 mt-1">MP4, MOV, MKV up to 5GB</span>
            </div>
          )}
        </div>

        {/* Error message */}
        {errorMessage && (
          <div className="mt-3 p-3 bg-rose-950/40 border border-rose-800/60 rounded-xl flex items-center gap-2 text-xs text-rose-300 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Priority Setting */}
        <div className="mt-4 flex items-center justify-between bg-slate-950/80 border border-slate-800/80 px-3.5 py-2.5 rounded-xl text-xs">
          <span className="text-slate-400 font-medium">Queue Priority:</span>
          <select
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700/80 text-slate-200 rounded-lg px-2.5 py-1 text-xs focus:outline-none focus:border-cyan-500 font-medium"
          >
            <option value={1}>1 - Highest (VIP Clip)</option>
            <option value={3}>3 - High</option>
            <option value={5}>5 - Normal (Default)</option>
            <option value={8}>8 - Low</option>
            <option value={10}>10 - Batch / Archive</option>
          </select>
        </div>

        {/* Upload progress */}
        {uploading && (
          <div className="mt-4 space-y-1.5 animate-in fade-in">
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
        className="w-full mt-6 py-3 px-4 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 disabled:opacity-40 disabled:pointer-events-none text-white rounded-xl font-semibold text-sm transition-all flex items-center justify-center gap-2 shadow-lg shadow-cyan-500/20 active:scale-[0.99]"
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
