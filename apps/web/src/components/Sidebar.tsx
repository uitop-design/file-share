import { FolderOpen, Link2, Trash2, Upload } from 'lucide-react';
import type { User } from '@/lib/types';
import { QuotaBar } from './QuotaBar';

export type View = 'files' | 'shared' | 'trash';

type Props = {
  users: User[];
  user: User;
  onUserChange: (id: string) => void;
  view: View;
  onViewChange: (view: View) => void;
  onUpload: () => void;
};

const nav: { view: View; label: string; Icon: typeof FolderOpen }[] = [
  { view: 'files', label: 'My files', Icon: FolderOpen },
  { view: 'shared', label: 'Shared links', Icon: Link2 },
  { view: 'trash', label: 'Trash', Icon: Trash2 },
];

export function initials(name: string): string {
  return name
    .split(' ')
    .map((part) => part[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function Sidebar({ users, user, onUserChange, view, onViewChange, onUpload }: Props) {
  return (
    <aside className="flex w-64 shrink-0 flex-col border-r border-slate-200 bg-white">
      <div className="flex items-center gap-2 px-5 py-5">
        <img src="/favicon.svg" alt="" className="size-7" />
        <span className="text-lg font-semibold tracking-tight">File Share</span>
      </div>

      <div className="px-4">
        <label className="mb-1 block text-xs font-medium text-slate-500" htmlFor="user-picker">
          Signed in as
        </label>
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
            {initials(user.name)}
          </span>
          <select
            id="user-picker"
            value={user.id}
            onChange={(event) => onUserChange(event.target.value)}
            className="min-w-0 flex-1 bg-transparent text-sm font-medium outline-none"
          >
            {users.map((option) => (
              <option key={option.id} value={option.id}>
                {option.name}
              </option>
            ))}
          </select>
        </div>
        <p className="mt-1 truncate px-1 text-xs text-slate-400">{user.email}</p>

        <button
          type="button"
          onClick={onUpload}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-medium text-white shadow-sm hover:bg-indigo-500"
        >
          <Upload className="size-4" />
          Upload files
        </button>
      </div>

      <nav className="mt-4 flex flex-col gap-0.5 px-3">
        {nav.map(({ view: target, label, Icon }) => (
          <button
            key={target}
            type="button"
            onClick={() => onViewChange(target)}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
              view === target
                ? 'bg-indigo-50 font-medium text-indigo-700'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Icon className="size-4" />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-auto p-4">
        <QuotaBar user={user} />
      </div>
    </aside>
  );
}
