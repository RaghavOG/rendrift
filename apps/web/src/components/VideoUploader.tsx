'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, FileVideo, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';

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
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-semibold text-slate-100 flex items-center gap-2">
            <UploadCloud className="w-5 h-5 text-cyan-400" />
            Ingest Source Video
          </h2>
          <span className="text-[11px] font-mono bg-slate-800 text-slate-400 px-2 py-0.5 rounded">
            Zero-Buffer I/O
          </span>
        </div>
        <p className="text-slate-400 text-xs mb-5">
          Streams directly from your browser to MinIO storage via Go <code className="text-cyan-400">io.Copy</code> pipe.
        </p>

        {/* Drag and Drop Box */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer transition-all ${
            dragActive
              ? 'border-cyan-500 bg-cyan-950/20'
              : 'border-slate-700/80 hover:border-slate-500 bg-slate-950/40'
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
            <div className="flex flex-col items-center text-center">
              <FileVideo className="w-10 h-10 text-cyan-400 mb-2" />
              <span className="text-sm font-medium text-slate-200 truncate max-w-[220px]">
                {selectedFile.name}
              </span>
              <span className="text-xs text-slate-500 mt-0.5">
                {formatFileSize(selectedFile.size)}
              </span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center">
              <UploadCloud className="w-10 h-10 text-slate-500 mb-2" />
              <span className="text-sm font-medium text-slate-300">
                Drag video here or click to browse
              </span>
              <span className="text-xs text-slate-500 mt-1">MP4, MOV, MKV up to 5GB</span>
            </div>
          )}
        </div>

        {/* Error message banner */}
        {errorMessage && (
          <div className="mt-3 p-3 bg-red-950/40 border border-red-800/60 rounded-lg flex items-center gap-2 text-xs text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-400" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Priority Setting */}
        <div className="mt-4 flex items-center justify-between bg-slate-950/40 border border-slate-800 px-3 py-2 rounded-lg text-xs">
          <span className="text-slate-400">Queue Priority:</span>
          <select
            value={priority}
            onChange={(e) => setPriority(Number(e.target.value))}
            className="bg-slate-900 border border-slate-700 text-slate-200 rounded px-2 py-1 text-xs focus:outline-none focus:border-cyan-500"
          >
            <option value={1}>1 - Highest (VIP / Short Clip)</option>
            <option value={3}>3 - High</option>
            <option value={5}>5 - Normal (Default)</option>
            <option value={8}>8 - Low</option>
            <option value={10}>10 - Lowest (Batch / Background)</option>
          </select>
        </div>

        {/* Upload progress bar */}
        {uploading && (
          <div className="mt-4 space-y-1">
            <div className="flex justify-between text-xs text-slate-400">
              <span>Streaming to MinIO...</span>
              <span className="font-mono text-cyan-400">{uploadProgress}%</span>
            </div>
            <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
              <div
                className="bg-cyan-500 h-full transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <button
        onClick={handleUpload}
        disabled={!selectedFile || uploading}
        className="w-full mt-6 py-2.5 px-4 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 disabled:pointer-events-none text-white rounded-lg font-medium text-sm transition-all flex items-center justify-center gap-2"
      >
        {uploading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Streaming Ingest...
          </>
        ) : (
          <>
            <CheckCircle className="w-4 h-4" />
            Start Processing Pipeline
          </>
        )}
      </button>
    </div>
  );
}
