import type {
  FileItem,
  FolderItem,
  Listing,
  PublicShare,
  Share,
  TrashListing,
  User,
} from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

let actingUserId: string | null = null;

/** No login in this app: every request acts as the user picked in the sidebar. */
export function setActingUser(id: string | null): void {
  actingUserId = id;
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  if (actingUserId) headers['x-user-id'] = actingUserId;
  if (body !== undefined) headers['content-type'] = 'application/json';

  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 204) return undefined as T;

  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (data ?? {}) as { code?: string; message?: string };
    throw new ApiError(
      response.status,
      error.code ?? 'UNKNOWN',
      error.message ?? `Request failed (${response.status})`,
    );
  }
  return data as T;
}

export const api = {
  users: () => request<User[]>('GET', '/users'),
  browse: (folderId: string | null) =>
    request<Listing>('GET', folderId ? `/browse?folderId=${folderId}` : '/browse'),
  createFolder: (name: string, parentId: string | null) =>
    request<FolderItem>('POST', '/folders', { name, parentId }),
  renameFolder: (id: string, name: string) =>
    request<FolderItem>('PATCH', `/folders/${id}`, { name }),
  trashFolder: (id: string) => request<FolderItem>('DELETE', `/folders/${id}`),

  startUpload: (input: { name: string; size: number; mimeType: string; folderId: string | null }) =>
    request<{ file: FileItem; uploadUrl: string }>('POST', '/uploads', input),
  completeUpload: (id: string) => request<FileItem>('POST', `/uploads/${id}/complete`),
  cancelUpload: (id: string) => request<void>('DELETE', `/uploads/${id}`),

  renameFile: (id: string, name: string) => request<FileItem>('PATCH', `/files/${id}`, { name }),
  trashFile: (id: string) => request<FileItem>('DELETE', `/files/${id}`),
  fileUrl: (id: string, inline: boolean) =>
    request<{ url: string }>('GET', `/files/${id}/download?inline=${inline}`),

  trash: () => request<TrashListing>('GET', '/trash'),
  restore: (kind: 'folder' | 'file', id: string) =>
    request<unknown>('POST', `/trash/${kind}/${id}/restore`),
  deleteForever: (kind: 'folder' | 'file', id: string) =>
    request<void>('DELETE', `/trash/${kind}/${id}`),
  emptyTrash: () => request<{ deleted: number }>('DELETE', '/trash'),

  shares: (fileId?: string) =>
    request<Share[]>('GET', fileId ? `/shares?fileId=${fileId}` : '/shares'),
  createShare: (
    fileId: string,
    input: { password?: string; expiresAt?: string; maxDownloads?: number },
  ) => request<Share>('POST', `/files/${fileId}/shares`, input),
  revokeShare: (id: string) => request<Share>('DELETE', `/shares/${id}`),

  publicShare: (token: string) => request<PublicShare>('GET', `/s/${token}`),
  redeemShare: (token: string, password?: string) =>
    request<{ url: string }>('POST', `/s/${token}/download`, { password }),
};
