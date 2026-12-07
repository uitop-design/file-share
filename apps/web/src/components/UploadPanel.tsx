import { CheckCircle2, CircleAlert, Loader2, X } from 'lucide-react';
import { formatBytes } from '@/lib/format';
import type { UploadState } from '@/lib/useUploads';

type Props = {
  uploads: UploadState[];
  onCancel: (key: string) => void;
  onClear: () => void;
};

export function UploadPanel({ uploads, onCancel, onClear }: Props) {
  if (uploads.length === 0) return null;
  const active = uploads.filter((u) => u.status === 'uploading' || u.status === 'queued').length;

  return (
    <div className="fixed right-6 bottom-6 z-30 w-96 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2.5">
        <p className="text-sm font-medium">
          {active > 0 ? `Uploading ${active} of ${uploads.length}` : 'Uploads finished'}
        </p>
        {active === 0 && (
          <button
            type="button"
            onClick={onClear}
            className="rounded p-1 text-slate-500 hover:bg-slate-100"
          >
            <X className="size-4" />
          </button>
        )}
      </div>
      <ul className="max-h-72 divide-y divide-slate-100 overflow-auto">
        {uploads.map((item) => (
          <li key={item.key} className="px-4 py-2.5">
            <div className="flex items-center gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <span className="text-xs text-slate-400">{formatBytes(item.size)}</span>
              {item.status === 'done' && <CheckCircle2 className="size-4 text-emerald-500" />}
              {item.status === 'error' && <CircleAlert className="size-4 text-red-500" />}
              {(item.status === 'uploading' || item.status === 'queued') && (
                <>
                  <Loader2 className="size-4 animate-spin text-indigo-500" />
                  <button
                    type="button"
                    onClick={() => onCancel(item.key)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Cancel
                  </button>
                </>
              )}
            </div>
            {(item.status === 'uploading' || item.status === 'queued') && (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-500 transition-[width]"
                  style={{ width: `${Math.round(item.progress * 100)}%` }}
                />
              </div>
            )}
            {item.status === 'error' && <p className="mt-1 text-xs text-red-600">{item.error}</p>}
            {item.status === 'cancelled' && (
              <p className="mt-1 text-xs text-slate-400">Cancelled</p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
