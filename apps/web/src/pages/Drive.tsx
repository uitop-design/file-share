import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { FileBrowser } from '@/components/FileBrowser';
import { SharesView } from '@/components/SharesView';
import { Sidebar, type View } from '@/components/Sidebar';
import { TrashView } from '@/components/TrashView';
import { UploadPanel } from '@/components/UploadPanel';
import { api, setActingUser } from '@/lib/api';
import { useUploads } from '@/lib/useUploads';

const USER_KEY = 'file-share:user';

export function Drive() {
  const queryClient = useQueryClient();
  const users = useQuery({ queryKey: ['users'], queryFn: api.users });
  const [userId, setUserId] = useState(() => localStorage.getItem(USER_KEY));
  const [view, setView] = useState<View>('files');
  const [folderId, setFolderId] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const { uploads, upload, cancel, clearFinished } = useUploads();

  if (users.isPending) {
    return <Loader2 className="mx-auto mt-40 size-6 animate-spin text-slate-400" />;
  }
  if (users.isError || users.data.length === 0) {
    return (
      <p className="mt-40 text-center text-sm text-slate-500">
        {users.isError ? users.error.message : 'No users yet. Run the seed first.'}
      </p>
    );
  }

  const user = users.data.find((u) => u.id === userId) ?? users.data[0];
  if (!user) return null;
  // Set before children render so their queries go out as this user.
  setActingUser(user.id);

  function switchUser(id: string) {
    localStorage.setItem(USER_KEY, id);
    setUserId(id);
    setFolderId(null);
    setView('files');
    queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== 'users' });
  }

  function startUpload(files: File[]) {
    if (view !== 'files') setView('files');
    void upload(files, view === 'files' ? folderId : null);
  }

  return (
    <div className="flex h-screen">
      <Sidebar
        users={users.data}
        user={user}
        onUserChange={switchUser}
        view={view}
        onViewChange={(next) => {
          setView(next);
          if (next === 'files') setFolderId(null);
        }}
        onUpload={() => picker.current?.click()}
      />
      <main className="flex min-w-0 flex-1 flex-col">
        {view === 'files' && (
          <FileBrowser
            userId={user.id}
            folderId={folderId}
            onOpenFolder={setFolderId}
            onUpload={startUpload}
          />
        )}
        {view === 'shared' && <SharesView userId={user.id} />}
        {view === 'trash' && <TrashView userId={user.id} />}
      </main>
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          event.target.value = '';
          if (files.length > 0) startUpload(files);
        }}
      />
      <UploadPanel uploads={uploads} onCancel={cancel} onClear={clearFinished} />
    </div>
  );
}
