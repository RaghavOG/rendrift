// Loosely coupled client-side contracts matching backend REST & SSE APIs

export type JobStatus = 'pending' | 'planning' | 'processing' | 'completed' | 'failed';

export type TaskType =
  | 'transcode_1080p'
  | 'transcode_720p'
  | 'transcode_480p'
  | 'transcode_360p'
  | 'thumbnail'
  | 'hls_package';

export interface TaskState {
  id: string;
  type: TaskType;
  status: JobStatus;
  progress: number; // 0-100
  error?: string;
}

export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  role: string;
  createdAt?: string;
}

export interface PublicVideo {
  id: string;
  title: string;
  durationS: number;
  resolution: string;
  codec: string;
  views: number;
  thumbnailUrl: string;
  hlsUrl: string;
  directMp4Url: string;
  createdAt: string;
  authorName: string;
  authorAvatar: string;
}

export interface JobDetail {
  id: string;
  workspaceId: string;
  title?: string;
  isPublic?: boolean;
  views?: number;
  authorName?: string;
  authorAvatar?: string;
  status: JobStatus;
  sourceKey: string;
  durationS?: number;
  sourceRes?: string;
  createdAt: string;
  tasks: TaskState[];
  playbackUrl?: string;
  thumbnailUrl?: string;
}

export interface ProgressUpdateMessage {
  jobId: string;
  taskId: string;
  taskType: TaskType;
  pct: number;
  fps: number;
  ts: string;
}
