import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { api } from '@/lib/api';
import { formatBytes, formatDate } from '@/lib/format';
import { FileIcon } from './FileIcon';
import { CopyLinkButton } from './ShareDialog';
import { ShareBadge, shareTerms } from './ShareStatus';

export function SharesView({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const shares = useQuery({ queryKey: ['shares', userId], queryFn: () => api.shares() });
  const revoke = useMutation({
    mutationFn: api.revokeShare,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['shares'] }),
  });

  return (
    <section className="flex min-h-0 flex-1 flex-col">
      <header className="border-b border-slate-200 bg-white px-8 py-4">
        <h1 className="font-semibold">Shared links</h1>
        <p className="text-xs text-slate-500">Every link you created, newest first.</p>
      </header>
      <div className="min-h-0 flex-1 overflow-auto px-8 py-6">
        {shares.isPending && (
          <Loader2 className="mx-auto mt-20 size-6 animate-spin text-slate-400" />
        )}
        {shares.data?.length === 0 && (
          <p className="mt-20 text-center text-sm text-slate-500">
            No links yet. Use the link icon next to a file to share it.
          </p>
        )}
        {shares.data && shares.data.length > 0 && (
          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white shadow-sm">
            {shares.data.map((share) => (
              <li key={share.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <FileIcon mimeType={share.file.mimeType} name={share.file.name} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2">
                    <span className="truncate font-medium">{share.file.name}</span>
                    <ShareBadge share={share} />
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatBytes(share.file.size)} · created {formatDate(share.createdAt)} ·{' '}
                    {shareTerms(share)}
                  </p>
                </div>
                {share.active && <CopyLinkButton token={share.token} />}
                {!share.revokedAt && (
                  <button
                    type="button"
                    onClick={() => revoke.mutate(share.id)}
                    className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                  >
                    Revoke
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
