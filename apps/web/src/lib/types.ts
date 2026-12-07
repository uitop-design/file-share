export type User = {
  id: string;
  name: string;
  email: string;
  quotaBytes: number;
  usedBytes: number;
};

export type FolderItem = {
  id: string;
  parentId: string | null;
  name: string;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type FileItem = {
  id: string;
  folderId: string | null;
  name: string;
  mimeType: string;
  size: number;
  status: 'PENDING' | 'READY';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
};

export type Listing = {
  folder: FolderItem | null;
  path: { id: string; name: string }[];
  folders: (FolderItem & { itemCount: number })[];
  files: (FileItem & { thumbnailUrl: string | null })[];
};

export type TrashListing = {
  retentionDays: number;
  folders: (FolderItem & { location: string | null })[];
  files: (FileItem & { location: string | null })[];
};

export type Share = {
  id: string;
  fileId: string;
  token: string;
  hasPassword: boolean;
  expiresAt: string | null;
  maxDownloads: number | null;
  downloadCount: number;
  createdAt: string;
  revokedAt: string | null;
  active: boolean;
  file: { name: string; size: number; mimeType: string };
};

export type PublicShare = {
  fileName: string;
  size: number;
  mimeType: string;
  sharedBy: string;
  requiresPassword: boolean;
  expiresAt: string | null;
  downloadsLeft: number | null;
};
