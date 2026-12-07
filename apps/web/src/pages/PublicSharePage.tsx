import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, Loader2, Lock } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { FileIcon } from '@/components/FileIcon';
import { api } from '@/lib/api';
import { formatBytes, formatDateTime } from '@/lib/format';

/** What a recipient sees when they open a share link. */
export function PublicSharePage({ token }: { token: string }) {
  const [password, setPassword] = useState('');
  const share = useQuery({
    queryKey: ['public-share', token],
    queryFn: () => api.publicShare(token),
    retry: false,
  });

  const download = useMutation({
    mutationFn: () => api.redeemShare(token, password || undefined),
    onSuccess: ({ url }) => {
      window.location.assign(url);
      void share.refetch();
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    download.mutate();
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-6 flex items-center gap-2 text-sm text-slate-500">
          <img src="/favicon.svg" alt="" className="size-5" />
          File Share
        </div>

        {share.isPending && <Loader2 className="mx-auto size-6 animate-spin text-slate-400" />}
        {share.isError && (
          <div className="text-center">
            <p className="font-semibold">Link unavailable</p>
            <p className="mt-1 text-sm text-slate-500">{share.error.message}</p>
          </div>
        )}
        {share.data && (
          <form onSubmit={submit}>
            <div className="flex items-center gap-3">
              <FileIcon mimeType={share.data.mimeType} name={share.data.fileName} />
              <div className="min-w-0">
                <p className="truncate font-semibold">{share.data.fileName}</p>
                <p className="text-sm text-slate-500">
                  {formatBytes(share.data.size)} · shared by {share.data.sharedBy}
                </p>
              </div>
            </div>

            <dl className="mt-5 space-y-1 text-sm text-slate-500">
              {share.data.expiresAt && (
                <div>Available until {formatDateTime(share.data.expiresAt)}</div>
              )}
              {share.data.downloadsLeft !== null && (
                <div>
                  {share.data.downloadsLeft}{' '}
                  {share.data.downloadsLeft === 1 ? 'download' : 'downloads'} left
                </div>
              )}
            </dl>

            {share.data.requiresPassword && (
              <label className="mt-5 block text-sm">
                <span className="mb-1 flex items-center gap-1.5 font-medium text-slate-700">
                  <Lock className="size-3.5" />
                  Password
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 outline-none focus:border-indigo-500"
                />
              </label>
            )}
            {download.isError && (
              <p className="mt-3 text-sm text-red-600">{download.error.message}</p>
            )}
            <button
              type="submit"
              disabled={download.isPending || (share.data.requiresPassword && !password)}
              className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Download className="size-4" />
              Download
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
