'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { TaskState, JobStatus, TaskType } from '../types';

interface UseSSEResult {
  tasks: TaskState[];
  jobStatus: JobStatus;
  overallProgress: number;
  isConnected: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

const DEFAULT_TASKS: TaskState[] = [
  { id: '1', type: 'transcode_1080p', status: 'pending', progress: 0 },
  { id: '2', type: 'transcode_720p', status: 'pending', progress: 0 },
  { id: '3', type: 'transcode_480p', status: 'pending', progress: 0 },
  { id: '4', type: 'transcode_360p', status: 'pending', progress: 0 },
  { id: '5', type: 'thumbnail', status: 'pending', progress: 0 },
  { id: '6', type: 'hls_package', status: 'pending', progress: 0 },
];

export function useSSE(jobId: string | null): UseSSEResult {
  const [tasks, setTasks] = useState<TaskState[]>(DEFAULT_TASKS);
  const [jobStatus, setJobStatus] = useState<JobStatus>('pending');
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const activeJobIdRef = useRef<string | null>(jobId);
  activeJobIdRef.current = jobId;

  // Immediate REST snapshot fetch
  const fetchJobSnapshot = useCallback(async (id: string) => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
      const res = await fetch(`${apiUrl}/api/v1/jobs/${id}`, { cache: 'no-store' });
      if (res.ok) {
        const data = await res.json();
        if (data.job && data.job.status) {
          setJobStatus(data.job.status as JobStatus);
        }
        if (Array.isArray(data.tasks) && data.tasks.length > 0) {
          setTasks((prev) =>
            DEFAULT_TASKS.map((def) => {
              const matched = data.tasks.find((t: any) => t.type === def.type);
              if (matched) {
                return {
                  id: matched.id,
                  type: matched.type as TaskType,
                  status: (matched.status || 'pending') as JobStatus,
                  progress: matched.status === 'completed' ? 100 : (matched.progress || 0),
                  error: matched.error || undefined,
                };
              }
              return def;
            })
          );
        }
      }
    } catch (err) {
      console.warn('Initial job snapshot fetch error:', err);
    }
  }, []);

  const refetch = useCallback(async () => {
    if (activeJobIdRef.current) {
      await fetchJobSnapshot(activeJobIdRef.current);
    }
  }, [fetchJobSnapshot]);

  useEffect(() => {
    if (!jobId) {
      setTasks(DEFAULT_TASKS);
      setJobStatus('pending');
      setIsConnected(false);
      setError(null);
      return;
    }

    // 1. Initial immediate snapshot
    fetchJobSnapshot(jobId);

    // 2. Establish live SSE stream
    const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080';
    const sseUrl = `${apiUrl}/api/v1/jobs/${jobId}/progress`;

    let es: EventSource | null = null;
    try {
      es = new EventSource(sseUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
        setError(null);
      };

      es.onerror = () => {
        setIsConnected(false);
      };

      es.addEventListener('init', () => {
        setIsConnected(true);
        setError(null);
      });

      es.addEventListener('progress', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          setIsConnected(true);
          setTasks((prev) =>
            prev.map((task) => {
              if (task.type === data.taskType) {
                const newStatus: JobStatus = data.pct >= 100 ? 'completed' : 'processing';
                return {
                  ...task,
                  id: data.taskId || task.id,
                  progress: Math.min(100, Math.max(task.progress, data.pct)),
                  status: newStatus,
                };
              }
              return task;
            })
          );
        } catch (err) {
          console.error('Failed to parse SSE progress:', err);
        }
      });

      es.addEventListener('task_complete', (e: MessageEvent) => {
        try {
          const data = JSON.parse(e.data);
          setTasks((prev) =>
            prev.map((task) =>
              task.type === data.taskType
                ? { ...task, status: 'completed', progress: 100 }
                : task
            )
          );
        } catch (err) {
          console.error('Failed to parse task_complete:', err);
        }
      });

      es.addEventListener('job_complete', () => {
        setJobStatus('completed');
        setIsConnected(true);
        setTasks((prev) => prev.map((t) => ({ ...t, status: 'completed', progress: 100 })));
      });
    } catch (e) {
      console.warn('Failed to initialize EventSource:', e);
    }

    // 3. Resilient heartbeat fallback sync (every 2.5s) to guarantee zero UI stalls
    const pollInterval = setInterval(() => {
      if (activeJobIdRef.current) {
        fetchJobSnapshot(activeJobIdRef.current);
      }
    }, 2500);

    return () => {
      clearInterval(pollInterval);
      if (es) {
        es.close();
      }
      eventSourceRef.current = null;
    };
  }, [jobId, fetchJobSnapshot]);

  // Derive overall progress (average of all 6 tasks)
  const overallProgress = Math.round(
    tasks.reduce((sum, t) => sum + (t.status === 'completed' ? 100 : t.progress), 0) / tasks.length
  );

  return { tasks, jobStatus, overallProgress, isConnected, error, refetch };
}
