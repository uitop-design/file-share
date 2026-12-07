import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useRef, useState } from 'react';
import { ApiError, api } from './api';
import { putWithProgress } from './upload';

export type UploadState = {
  key: string;
  name: string;
  size: number;
  progress: number;
  status: 'queued' | 'uploading' | 'done' | 'error' | 'cancelled';
  error?: string;
};

const PARALLEL = 3;

/**
 * Upload queue: asks the API for a presigned URL, PUTs the bytes to storage with progress,
 * then confirms the upload. Three files go at a time.
 */
export function useUploads() {
  const queryClient = useQueryClient();
  const [uploads, setUploads] = useState<UploadState[]>([]);
  const controllers = useRef(new Map<string, AbortController>());

  const patch = useCallback((key: string, change: Partial<UploadState>) => {
    setUploads((list) => list.map((item) => (item.key === key ? { ...item, ...change } : item)));
  }, []);

  const uploadOne = useCallback(
    async (key: string, file: File, folderId: string | null) => {
      const controller = new AbortController();
      controllers.current.set(key, controller);
      let pendingId: string | null = null;
      try {
        patch(key, { status: 'uploading' });
        const mimeType = file.type || 'application/octet-stream';
        const started = await api.startUpload({
          name: file.name,
          size: file.size,
          mimeType,
          folderId,
        });
        pendingId = started.file.id;
        await putWithProgress(
          started.uploadUrl,
          file,
          mimeType,
          (progress) => patch(key, { progress }),
          controller.signal,
        );
        await api.completeUpload(started.file.id);
        patch(key, { status: 'done', progress: 1 });
      } catch (error) {
        const cancelled = error instanceof DOMException && error.name === 'AbortError';
        if (pendingId) await api.cancelUpload(pendingId).catch(() => undefined);
        patch(key, {
          status: cancelled ? 'cancelled' : 'error',
          error: error instanceof ApiError || error instanceof Error ? error.message : undefined,
        });
      } finally {
        controllers.current.delete(key);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['browse'] }),
          queryClient.invalidateQueries({ queryKey: ['users'] }),
        ]);
      }
    },
    [patch, queryClient],
  );

  const upload = useCallback(
    async (files: File[], folderId: string | null) => {
      const items = files.map((file) => ({
        file,
        state: {
          key: crypto.randomUUID(),
          name: file.name,
          size: file.size,
          progress: 0,
          status: 'queued' as const,
        },
      }));
      setUploads((list) => [...items.map((item) => item.state), ...list]);

      const queue = [...items];
      const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
          await uploadOne(next.state.key, next.file, folderId);
        }
      };
      await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
    },
    [uploadOne],
  );

  const cancel = useCallback((key: string) => controllers.current.get(key)?.abort(), []);

  const clearFinished = useCallback(() => {
    setUploads((list) =>
      list.filter((item) => item.status === 'uploading' || item.status === 'queued'),
    );
  }, []);

  return { uploads, upload, cancel, clearFinished };
}
