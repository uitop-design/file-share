import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Folder, Loader2, RotateCcw, Trash2, X } from 'lucide-react';
import { api } from '@/lib/api';
import { formatBytes, formatDate } from '@/lib/format';
import { FileIcon } from './FileIcon';

type Item = {
  kind: 'folder' | 'file';
  id: string;
  name: string;
  mimeType?: string;
  size?: number;
  location: string | null;
  deletedAt: string;
};

export function TrashView({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const trash = useQuery({ queryKey: ['trash', userId], queryFn: api.trash });

  const refresh = () =>
    Promise.all(
      ['trash', 'browse', 'users', 'shares'].map((key) =>
        queryClient.invalidateQueries({ queryKey: [key] }),
      ),
    );

  const restore = useMutation({
    mutationFn: (item: Item) => api.restore(item.kind, item.id),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (item: Item) => api.deleteForever(item.kind, item.id),
    onSuccess: refresh,
  });
  const empty = useMutation({ mutationFn: api.emptyTrash, onSuccess: refresh });

  const items: Item[] = [
    ...(trash.data?.folders ?? []).map((f) => ({
      kind: 'folder' as const,
      id: f.id,
      name: f.name,
      location: f.location,
      deletedAt: f.deletedAt ?? f.updatedAt,
    })),
    ...(trash.data?.files ?? []).map((f) => ({
      kind: 'file' as const,
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      size: f.size,
      location: f.location,
      deletedAt: f.deletedAt ?? f.updatedAt,
    })),
  ].sort((a, b) => b.deletedAt.localeCompare(a.deletedAt));

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-8 py-4">
        <div>
          <h1 className="font-semibold">Trash</h1>
          <p className="text-xs text-slate-500">
            Items stay here for {trash.data?.retentionDays ?? 30} days and still count toward your
            storage.
          </p>
        </div>
        <button
          type="button"
          disabled={items.length === 0 || empty.isPending}
          onClick={() => {
            if (window.confirm('Delete everything in trash for good?')) empty.mutate();
          }}
          className="flex items-center gap-2 rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-40"
        >
          <Trash2 className="size-4" />
          Empty trash
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-8 py-6">
        {trash.isPending && (
          <Loader2 className="mx-auto mt-20 size-6 animate-spin text-slate-400" />
        )}
        {trash.data && items.length === 0 && (
          <p className="mt-20 text-center text-sm text-slate-500">Trash is empty.</p>
        )}
        {items.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 px-4 py-2.5 text-sm">
                {item.kind === 'folder' ? (
                  <span className="flex size-9 items-center justify-center rounded-md bg-amber-50 text-amber-500">
                    <Folder className="size-5 fill-amber-200" />
                  </span>
                ) : (
                  <FileIcon mimeType={item.mimeType ?? ''} name={item.name} />
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{item.name}</p>
                  <p className="text-xs text-slate-500">
                    From {item.location ?? 'My files'} · deleted {formatDate(item.deletedAt)}
                    {item.size !== undefined && ` · ${formatBytes(item.size)}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => restore.mutate(item)}
                  className="flex items-center gap-1.5 rounded-md px-2 py-1 text-slate-600 hover:bg-slate-100"
                >
                  <RotateCcw className="size-4" />
                  Restore
                </button>
                <button
                  type="button"
                  title="Delete forever"
                  onClick={() => remove.mutate(item)}
                  className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
