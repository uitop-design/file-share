import { useQuery } from '@tanstack/react-query';
import { Download, Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { fileKind, formatBytes, formatDateTime } from '@/lib/format';
import type { FileItem } from '@/lib/types';
import { Modal } from './Modal';

type Props = { file: FileItem; onClose: () => void; onDownload: () => void };

export function PreviewModal({ file, onClose, onDownload }: Props) {
  const kind = fileKind(file.mimeType, file.name);
  const preview = useQuery({
    queryKey: ['preview', file.id],
    queryFn: () => api.fileUrl(file.id, true),
    staleTime: 4 * 60_000,
  });

  return (
    <Modal title={file.name} onClose={onClose} wide>
      <div className="flex h-[70vh] items-center justify-center rounded-lg bg-slate-100">
        {preview.isPending && <Loader2 className="size-6 animate-spin text-slate-400" />}
        {preview.isError && <p className="text-sm text-red-600">{preview.error.message}</p>}
        {preview.data && kind === 'image' && (
          <img
            src={preview.data.url}
            alt={file.name}
            className="max-h-full max-w-full object-contain"
          />
        )}
        {preview.data && kind === 'pdf' && (
          <iframe src={preview.data.url} title={file.name} className="size-full rounded-lg" />
        )}
      </div>
      <div className="mt-4 flex items-center justify-between text-sm text-slate-500">
        <span>
          {formatBytes(file.size)} · uploaded {formatDateTime(file.createdAt)}
        </span>
        <button
          type="button"
          onClick={onDownload}
          className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50"
        >
          <Download className="size-4" />
          Download
        </button>
      </div>
    </Modal>
  );
}
