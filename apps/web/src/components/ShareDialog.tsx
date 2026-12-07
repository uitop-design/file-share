import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Copy, Link2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { api } from '@/lib/api';
import { shareUrl } from '@/lib/format';
import type { FileItem, Share } from '@/lib/types';
import { Modal } from './Modal';
import { ShareBadge, shareTerms } from './ShareStatus';

const expiryOptions = [
  { label: 'Never', days: 0 },
  { label: '1 day', days: 1 },
  { label: '7 days', days: 7 },
  { label: '30 days', days: 30 },
];

export function CopyLinkButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        await navigator.clipboard.writeText(shareUrl(token));
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-indigo-600 hover:bg-indigo-50"
    >
      {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {copied ? 'Copied' : 'Copy link'}
    </button>
  );
}

export function ShareDialog({ file, onClose }: { file: FileItem; onClose: () => void }) {
  const queryClient = useQueryClient();
  const shares = useQuery({ queryKey: ['shares', file.id], queryFn: () => api.shares(file.id) });
  const [password, setPassword] = useState('');
  const [expiryDays, setExpiryDays] = useState(7);
  const [maxDownloads, setMaxDownloads] = useState('');

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['shares'] });

  const create = useMutation({
    mutationFn: () =>
      api.createShare(file.id, {
        password: password || undefined,
        expiresAt: expiryDays
          ? new Date(Date.now() + expiryDays * 86_400_000).toISOString()
          : undefined,
        maxDownloads: maxDownloads ? Number(maxDownloads) : undefined,
      }),
    onSuccess: () => {
      setPassword('');
      setMaxDownloads('');
      return refresh();
    },
  });

  const revoke = useMutation({
    mutationFn: (share: Share) => api.revokeShare(share.id),
    onSuccess: refresh,
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    create.mutate();
  }

  return (
    <Modal title={`Share "${file.name}"`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Expires after</span>
            <select
              value={expiryDays}
              onChange={(event) => setExpiryDays(Number(event.target.value))}
              className="w-full rounded-lg border border-slate-300 px-2 py-2"
            >
              {expiryOptions.map((option) => (
                <option key={option.days} value={option.days}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">Download limit</span>
            <input
              type="number"
              min={1}
              placeholder="Unlimited"
              value={maxDownloads}
              onChange={(event) => setMaxDownloads(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="mb-1 block font-medium text-slate-700">Password (optional)</span>
          <input
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 4 characters"
            className="w-full rounded-lg border border-slate-300 px-3 py-2"
          />
        </label>
        {create.isError && <p className="text-sm text-red-600">{create.error.message}</p>}
        <button
          type="submit"
          disabled={create.isPending}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
        >
          <Link2 className="size-4" />
          Create link
        </button>
      </form>

      <h3 className="mt-6 mb-2 text-sm font-medium text-slate-700">Links for this file</h3>
      {shares.data?.length === 0 && <p className="text-sm text-slate-400">No links yet.</p>}
      <ul className="space-y-2">
        {shares.data?.map((share) => (
          <li key={share.id} className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-center gap-2">
              <ShareBadge share={share} />
              <span className="min-w-0 flex-1 truncate font-mono text-xs text-slate-500">
                /s/{share.token}
              </span>
              {share.active && <CopyLinkButton token={share.token} />}
            </div>
            <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
              <span>{shareTerms(share)}</span>
              {!share.revokedAt && (
                <button
                  type="button"
                  onClick={() => revoke.mutate(share)}
                  className="text-red-600 hover:underline"
                >
                  Revoke
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
