import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ChevronRight,
  Download,
  Folder,
  FolderPlus,
  Home,
  Link2,
  Loader2,
  Pencil,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { type DragEvent, type ReactNode, useState } from 'react';
import { api } from '@/lib/api';
import { canPreview, formatBytes, formatDate } from '@/lib/format';
import type { FileItem, FolderItem } from '@/lib/types';
import { FileIcon } from './FileIcon';
import { NameDialog } from './NameDialog';
import { PreviewModal } from './PreviewModal';
import { ShareDialog } from './ShareDialog';

type Props = {
  userId: string;
  folderId: string | null;
  onOpenFolder: (id: string | null) => void;
  onUpload: (files: File[]) => void;
};

type Dialog =
  | { type: 'new-folder' }
  | { type: 'rename-folder'; folder: FolderItem }
  | { type: 'rename-file'; file: FileItem }
  | { type: 'share'; file: FileItem }
  | { type: 'preview'; file: FileItem };

export async function downloadFile(file: FileItem): Promise<void> {
  const { url } = await api.fileUrl(file.id, false);
  window.location.assign(url);
}

export function FileBrowser({ userId, folderId, onOpenFolder, onUpload }: Props) {
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [dragging, setDragging] = useState(false);

  const listing = useQuery({
    queryKey: ['browse', userId, folderId],
    queryFn: () => api.browse(folderId),
  });

  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['browse'] }),
      queryClient.invalidateQueries({ queryKey: ['trash'] }),
    ]);

  const trash = useMutation({
    mutationFn: async (item: { kind: 'folder' | 'file'; id: string }) => {
      if (item.kind === 'folder') await api.trashFolder(item.id);
      else await api.trashFile(item.id);
    },
    onSuccess: refresh,
  });

  function onDrop(event: DragEvent) {
    event.preventDefault();
    setDragging(false);
    const files = Array.from(event.dataTransfer.files);
    if (files.length > 0) onUpload(files);
  }

  const empty = listing.data && listing.data.folders.length + listing.data.files.length === 0;

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drop zone for files dragged from the desktop
    <section
      className="relative flex min-h-0 flex-1 flex-col"
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.currentTarget === event.target) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <header className="flex items-center gap-3 border-b border-slate-200 bg-white px-8 py-4">
        <nav className="flex min-w-0 flex-1 items-center gap-1 text-sm">
          <Crumb onClick={() => onOpenFolder(null)} current={folderId === null}>
            <Home className="size-4" />
            My files
          </Crumb>
          {listing.data?.path.map((entry) => (
            <span key={entry.id} className="flex min-w-0 items-center gap-1">
              <ChevronRight className="size-4 shrink-0 text-slate-300" />
              <Crumb onClick={() => onOpenFolder(entry.id)} current={entry.id === folderId}>
                {entry.name}
              </Crumb>
            </span>
          ))}
        </nav>
        <button
          type="button"
          onClick={() => setDialog({ type: 'new-folder' })}
          className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <FolderPlus className="size-4" />
          New folder
        </button>
      </header>

      <div className="min-h-0 flex-1 overflow-auto px-8 py-6">
        {listing.isPending && (
          <Loader2 className="mx-auto mt-20 size-6 animate-spin text-slate-400" />
        )}
        {listing.isError && (
          <div className="mt-20 text-center text-sm text-slate-500">
            <p className="text-red-600">{listing.error.message}</p>
            <button
              type="button"
              className="mt-2 text-indigo-600 hover:underline"
              onClick={() => onOpenFolder(null)}
            >
              Back to My files
            </button>
          </div>
        )}
        {empty && (
          <div className="mt-16 flex flex-col items-center text-center text-slate-500">
            <UploadCloud className="size-10 text-slate-300" />
            <p className="mt-3 font-medium text-slate-700">This folder is empty</p>
            <p className="text-sm">Drop files here or use the Upload button.</p>
          </div>
        )}
        {listing.data && !empty && (
          <table className="w-full table-fixed overflow-hidden rounded-xl border border-slate-200 bg-white text-sm shadow-sm">
            <thead className="bg-slate-50 text-left text-xs font-medium tracking-wide text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-2.5">Name</th>
                <th className="w-32 px-4 py-2.5">Size</th>
                <th className="w-40 px-4 py-2.5">Modified</th>
                <th className="w-44 px-4 py-2.5" aria-label="Actions" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {listing.data.folders.map((folder) => (
                <tr key={folder.id} className="group hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() => onOpenFolder(folder.id)}
                      className="flex w-full min-w-0 items-center gap-3 text-left"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-amber-50 text-amber-500">
                        <Folder className="size-5 fill-amber-200" />
                      </span>
                      <span className="truncate font-medium">{folder.name}</span>
                    </button>
                  </td>
                  <td className="px-4 py-2 text-slate-500">
                    {folder.itemCount} {folder.itemCount === 1 ? 'item' : 'items'}
                  </td>
                  <td className="px-4 py-2 text-slate-500">{formatDate(folder.updatedAt)}</td>
                  <td className="px-4 py-2">
                    <RowActions>
                      <Action
                        label="Rename"
                        onClick={() => setDialog({ type: 'rename-folder', folder })}
                      >
                        <Pencil className="size-4" />
                      </Action>
                      <Action
                        label="Move to trash"
                        onClick={() => trash.mutate({ kind: 'folder', id: folder.id })}
                      >
                        <Trash2 className="size-4" />
                      </Action>
                    </RowActions>
                  </td>
                </tr>
              ))}
              {listing.data.files.map((file) => (
                <tr key={file.id} className="group hover:bg-slate-50">
                  <td className="px-4 py-2">
                    <button
                      type="button"
                      onClick={() =>
                        canPreview(file.mimeType, file.name)
                          ? setDialog({ type: 'preview', file })
                          : downloadFile(file)
                      }
                      className="flex w-full min-w-0 items-center gap-3 text-left"
                    >
                      <FileIcon
                        mimeType={file.mimeType}
                        name={file.name}
                        thumbnailUrl={file.thumbnailUrl}
                      />
                      <span className="truncate">{file.name}</span>
                    </button>
                  </td>
                  <td className="px-4 py-2 text-slate-500 tabular-nums">
                    {formatBytes(file.size)}
                  </td>
                  <td className="px-4 py-2 text-slate-500">{formatDate(file.updatedAt)}</td>
                  <td className="px-4 py-2">
                    <RowActions>
                      <Action label="Share" onClick={() => setDialog({ type: 'share', file })}>
                        <Link2 className="size-4" />
                      </Action>
                      <Action label="Download" onClick={() => downloadFile(file)}>
                        <Download className="size-4" />
                      </Action>
                      <Action
                        label="Rename"
                        onClick={() => setDialog({ type: 'rename-file', file })}
                      >
                        <Pencil className="size-4" />
                      </Action>
                      <Action
                        label="Move to trash"
                        onClick={() => trash.mutate({ kind: 'file', id: file.id })}
                      >
                        <Trash2 className="size-4" />
                      </Action>
                    </RowActions>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-3 flex items-center justify-center rounded-2xl border-2 border-dashed border-indigo-400 bg-indigo-50/80">
          <p className="flex items-center gap-2 font-medium text-indigo-700">
            <UploadCloud className="size-5" />
            Drop to upload here
          </p>
        </div>
      )}

      {dialog?.type === 'new-folder' && (
        <NameDialog
          title="New folder"
          label="Folder name"
          submitLabel="Create"
          onSubmit={(name) => api.createFolder(name, folderId).then(refresh)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'rename-folder' && (
        <NameDialog
          title="Rename folder"
          label="Folder name"
          initial={dialog.folder.name}
          submitLabel="Rename"
          onSubmit={(name) => api.renameFolder(dialog.folder.id, name).then(refresh)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'rename-file' && (
        <NameDialog
          title="Rename file"
          label="File name"
          initial={dialog.file.name}
          submitLabel="Rename"
          onSubmit={(name) => api.renameFile(dialog.file.id, name).then(refresh)}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'share' && (
        <ShareDialog file={dialog.file} onClose={() => setDialog(null)} />
      )}
      {dialog?.type === 'preview' && (
        <PreviewModal
          file={dialog.file}
          onClose={() => setDialog(null)}
          onDownload={() => downloadFile(dialog.file)}
        />
      )}
    </section>
  );
}

function Crumb({
  children,
  onClick,
  current,
}: {
  children: ReactNode;
  onClick: () => void;
  current: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex min-w-0 items-center gap-1.5 truncate rounded-md px-2 py-1 ${
        current ? 'font-semibold text-slate-900' : 'text-slate-500 hover:bg-slate-100'
      }`}
    >
      {children}
    </button>
  );
}

function RowActions({ children }: { children: ReactNode }) {
  return (
    <div className="flex justify-end gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
      {children}
    </div>
  );
}

function Action({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="rounded-md p-1.5 text-slate-500 hover:bg-slate-200 hover:text-slate-800"
    >
      {children}
    </button>
  );
}
