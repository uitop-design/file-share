import type { File, Folder, ShareLink, User } from './generated/prisma/client.js';

export function folderDto(folder: Folder) {
  return {
    id: folder.id,
    parentId: folder.parentId,
    name: folder.name,
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
    deletedAt: folder.deletedAt,
  };
}

export function fileDto(file: File) {
  return {
    id: file.id,
    folderId: file.folderId,
    name: file.name,
    mimeType: file.mimeType,
    size: Number(file.size),
    status: file.status,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    deletedAt: file.deletedAt,
  };
}

export function shareDto(share: ShareLink, now = new Date()) {
  return {
    id: share.id,
    fileId: share.fileId,
    token: share.token,
    hasPassword: share.passwordHash !== null,
    expiresAt: share.expiresAt,
    maxDownloads: share.maxDownloads,
    downloadCount: share.downloadCount,
    createdAt: share.createdAt,
    revokedAt: share.revokedAt,
    active: shareUnavailableReason(share, now) === null,
  };
}

export function shareUnavailableReason(share: ShareLink, now = new Date()): string | null {
  if (share.revokedAt) return 'This link was revoked';
  if (share.expiresAt && share.expiresAt <= now) return 'This link has expired';
  if (share.maxDownloads !== null && share.downloadCount >= share.maxDownloads) {
    return 'This link reached its download limit';
  }
  return null;
}

export function userDto(user: User, usedBytes: number) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    quotaBytes: Number(user.quotaBytes),
    usedBytes,
  };
}
