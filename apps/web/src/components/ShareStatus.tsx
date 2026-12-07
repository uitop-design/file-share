import { formatDate } from '@/lib/format';
import type { Share } from '@/lib/types';

export function shareState(share: Share): { label: string; tone: string } {
  if (share.revokedAt) return { label: 'Revoked', tone: 'bg-slate-100 text-slate-500' };
  if (share.expiresAt && new Date(share.expiresAt) <= new Date()) {
    return { label: 'Expired', tone: 'bg-slate-100 text-slate-500' };
  }
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
    return { label: 'Limit reached', tone: 'bg-amber-50 text-amber-700' };
  }
  return { label: 'Active', tone: 'bg-emerald-50 text-emerald-700' };
}

export function ShareBadge({ share }: { share: Share }) {
  const { label, tone } = shareState(share);
  return <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${tone}`}>{label}</span>;
}

/** One line with the limits of a link: password, expiry and downloads. */
export function shareTerms(share: Share): string {
  const parts = [share.hasPassword ? 'Password' : 'No password'];
  parts.push(share.expiresAt ? `expires ${formatDate(share.expiresAt)}` : 'no expiry');
  parts.push(
    share.maxDownloads === null
      ? `${share.downloadCount} downloads`
      : `${share.downloadCount} of ${share.maxDownloads} downloads`,
  );
  return parts.join(' · ');
}
