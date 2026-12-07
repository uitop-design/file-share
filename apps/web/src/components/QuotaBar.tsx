import { HardDrive } from 'lucide-react';
import { formatBytes } from '@/lib/format';
import type { User } from '@/lib/types';

export function QuotaBar({ user }: { user: User }) {
  const ratio = user.quotaBytes > 0 ? user.usedBytes / user.quotaBytes : 1;
  const percent = Math.min(100, Math.round(ratio * 100));
  const color = ratio >= 0.95 ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-indigo-500';

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
        <HardDrive className="size-4 text-slate-500" />
        Storage
        <span className="ml-auto text-xs font-normal text-slate-500">{percent}%</span>
      </div>
      <div
        className="h-2 overflow-hidden rounded-full bg-slate-200"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {formatBytes(user.usedBytes)} of {formatBytes(user.quotaBytes)} used
      </p>
      {ratio >= 0.95 && (
        <p className="mt-1 text-xs text-red-600">Almost full. Empty the trash to free space.</p>
      )}
    </div>
  );
}
