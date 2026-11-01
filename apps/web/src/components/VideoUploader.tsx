'use client';

import React, { useState, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  UploadCloud,
  FileVideo,
  CheckCircle,
  AlertCircle,
  Loader2,
  Globe,
  Lock,
  ArrowRight,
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
    <div className="bg-surface-card border border-hairline rounded-lg p-6 flex flex-col justify-between h-full">
      <div>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-[18px] font-semibold text-ink flex items-center gap-2">
            <UploadCloud className="w-4 h-4 text-primary" />
            Ingest Source Video
          </h2>
          <span className="text-[10px] font-mono bg-canvas-soft text-body border border-hairline px-2 py-0.5 rounded-pill uppercase">
            Zero-Buffer I/O
          </span>
        </div>
        <p className="text-body text-[13px] mb-5">
          Streams directly from your browser to MinIO via Go <code className="text-ink font-mono bg-canvas-soft px-1 py-0.5 rounded-xs border border-hairline">io.Copy</code> pipe.
        </p>

        {/* Drag and Drop Zone */}
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border border-dashed rounded-md p-6 flex flex-col items-center justify-center cursor-pointer transition-colors ${
            dragActive
              ? 'border-primary bg-canvas-soft'
              : 'border-hairline-strong hover:border-ink bg-canvas-soft/50 hover:bg-canvas-soft'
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
              <div className="w-10 h-10 rounded-md bg-surface-card border border-hairline flex items-center justify-center text-primary mb-2">
                <FileVideo className="w-5 h-5" />
              </div>
              <span className="text-[13px] font-medium text-ink truncate max-w-[220px]">
                {selectedFile.name}
              </span>
              <span className="text-[11px] font-mono text-muted mt-1">
                {formatFileSize(selectedFile.size)}
              </span>
              <span className="text-[11px] text-body mt-1">Click to select another file</span>
            </div>
          ) : (
            <div className="flex flex-col items-center text-center py-2">
              <div className="w-10 h-10 rounded-md bg-surface-card border border-hairline flex items-center justify-center text-muted mb-2">
                <UploadCloud className="w-5 h-5 text-body" />
              </div>
              <span className="text-[14px] font-medium text-ink">
                Drag video here or click to browse
              </span>
              <span className="text-[12px] text-muted mt-1">MP4, MOV, MKV up to 5GB</span>
            </div>
          )}
        </div>

        {/* Video Title Input */}
        {selectedFile && (
          <div className="mt-4 space-y-1">
            <label className="block text-[12px] font-medium text-ink">Video Title</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Descriptive video title..."
              className="w-full bg-surface-card border border-hairline focus:border-ink rounded-md px-3 py-2 text-[13px] text-ink placeholder-muted outline-none transition-colors"
            />
          </div>
        )}

        {/* Error message */}
        {errorMessage && (
          <div className="mt-3 p-3 bg-semantic-error/10 border border-semantic-error/20 rounded-md flex items-center gap-2 text-[12px] text-semantic-error">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Settings: Public Toggle & Priority */}
        <div className="mt-4 space-y-2">
          {/* Public Feed Toggle */}
          <div
            onClick={() => setIsPublic(!isPublic)}
            className="flex items-center justify-between bg-canvas-soft border border-hairline px-3.5 py-2.5 rounded-md text-[13px] cursor-pointer hover:border-hairline-strong transition-colors"
          >
            <div className="flex items-center gap-2">
              {isPublic ? (
                <Globe className="w-4 h-4 text-primary" />
              ) : (
                <Lock className="w-4 h-4 text-muted" />
              )}
              <div>
                <span className="font-medium text-ink block leading-tight">
                  {isPublic ? 'Public Showcase' : 'Private Stream'}
                </span>
                <span className="text-[11px] text-muted block leading-tight">
                  {isPublic ? 'Visible on public feed' : 'Restricted to direct ID'}
                </span>
              </div>
            </div>
            <div
              className={`w-7 h-4 rounded-pill transition-colors relative ${
                isPublic ? 'bg-primary' : 'bg-hairline-strong'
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
          <div className="flex items-center justify-between bg-canvas-soft border border-hairline px-3.5 py-2.5 rounded-md text-[13px]">
            <span className="text-body font-medium">Queue Priority:</span>
            <select
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              className="bg-surface-card border border-hairline text-ink rounded-md px-2 py-1 text-[12px] focus:outline-none focus:border-ink font-mono"
            >
              <option value={1}>1 - Highest (VIP)</option>
              <option value={3}>3 - High</option>
              <option value={5}>5 - Normal (Default)</option>
              <option value={8}>8 - Low</option>
              <option value={10}>10 - Batch</option>
            </select>
          </div>
        </div>

        {/* Attribution */}
        <div className="mt-3 px-1 text-[11px] font-mono text-muted flex items-center justify-between">
          <span>Attribution:</span>
          <span className="text-body">
            {user ? `${user.name}` : 'Anonymous Creator'}
          </span>
        </div>

        {/* Upload progress */}
        {uploading && (
          <div className="mt-4 space-y-1.5">
            <div className="flex justify-between text-[12px] text-body">
              <span className="flex items-center gap-1.5">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" />
                Streaming to MinIO...
              </span>
              <span className="font-mono text-ink font-semibold">{uploadProgress}%</span>
            </div>
            <div className="w-full bg-hairline-soft h-1.5 rounded-pill overflow-hidden">
              <div
                className="bg-primary h-full transition-all duration-150 rounded-pill"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <button
        onClick={handleUpload}
        disabled={!selectedFile || uploading}
        className="w-full mt-6 py-2.5 px-4 bg-primary hover:bg-primary-hover active:bg-primary-active disabled:opacity-40 disabled:pointer-events-none text-white rounded-md font-medium text-[14px] transition-colors flex items-center justify-center gap-2"
      >
        {uploading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin" />
            Streaming Ingest...
          </>
        ) : (
          <>
            <span>Start Processing Pipeline</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </div>
  );
}
