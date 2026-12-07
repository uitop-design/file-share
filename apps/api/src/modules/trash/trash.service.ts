import type { FastifyBaseLogger } from 'fastify';
import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { fileDto, folderDto } from '../../serializers.js';
import { deleteObjects } from '../../storage.js';
import { folderPath, siblingNames, subtreeIds, uniqueName } from '../folders/tree.js';
import { PENDING_UPLOAD_TTL_MS } from '../users/quota.js';

export type TrashKind = 'folder' | 'file';

export const TRASH_RETENTION_DAYS = 30;

export async function listTrash(ownerId: string) {
  const [folders, files] = await Promise.all([
    prisma.folder.findMany({
      where: { ownerId, deletedAt: { not: null } },
      include: { parent: { select: { name: true } } },
      orderBy: { deletedAt: 'desc' },
    }),
    prisma.file.findMany({
      where: { ownerId, status: 'READY', deletedAt: { not: null } },
      include: { folder: { select: { name: true } } },
      orderBy: { deletedAt: 'desc' },
    }),
  ]);

  return {
    retentionDays: TRASH_RETENTION_DAYS,
    folders: folders.map((folder) => ({
      ...folderDto(folder),
      location: folder.parent?.name ?? null,
    })),
    files: files.map((file) => ({ ...fileDto(file), location: file.folder?.name ?? null })),
  };
}

/**
 * Brings an item back. When its old parent is gone or still in trash, it lands in the root,
 * and a clashing name gets a numeric suffix instead of failing the restore.
 */
export async function restore(ownerId: string, kind: TrashKind, id: string) {
  if (kind === 'folder') {
    const folder = await prisma.folder.findFirst({
      where: { id, ownerId, deletedAt: { not: null } },
    });
    if (!folder) throw notFound('Folder in trash');
    const parentId = (await parentIsActive(folder.parentId)) ? folder.parentId : null;
    const name = uniqueName(folder.name, await siblingNames(ownerId, parentId, 'folder'));
    const restored = await prisma.folder.update({
      where: { id },
      data: { deletedAt: null, parentId, name },
    });
    return folderDto(restored);
  }

  const file = await prisma.file.findFirst({ where: { id, ownerId, deletedAt: { not: null } } });
  if (!file) throw notFound('File in trash');
  const folderId = (await parentIsActive(file.folderId)) ? file.folderId : null;
  const name = uniqueName(file.name, await siblingNames(ownerId, folderId, 'file'));
  const restored = await prisma.file.update({
    where: { id },
    data: { deletedAt: null, folderId, name },
  });
  return fileDto(restored);
}

export async function deleteForever(ownerId: string, kind: TrashKind, id: string): Promise<void> {
  if (kind === 'folder') {
    const folder = await prisma.folder.findFirst({
      where: { id, ownerId, deletedAt: { not: null } },
    });
    if (!folder) throw notFound('Folder in trash');
    await purgeFolders([id]);
    return;
  }

  const file = await prisma.file.findFirst({ where: { id, ownerId, deletedAt: { not: null } } });
  if (!file) throw notFound('File in trash');
  await deleteObjects([file.storageKey]);
  await prisma.file.delete({ where: { id } });
}

export async function emptyTrash(ownerId: string): Promise<{ deleted: number }> {
  const [folders, files] = await Promise.all([
    prisma.folder.findMany({ where: { ownerId, deletedAt: { not: null } }, select: { id: true } }),
    prisma.file.findMany({
      where: { ownerId, deletedAt: { not: null } },
      select: { id: true, storageKey: true },
    }),
  ]);
  await deleteObjects(files.map((file) => file.storageKey));
  await prisma.file.deleteMany({ where: { id: { in: files.map((file) => file.id) } } });
  await purgeFolders(folders.map((folder) => folder.id));
  return { deleted: folders.length + files.length };
}

/** Deletes folders with everything nested in them, storage objects first. */
export async function purgeFolders(folderIds: string[]): Promise<void> {
  for (const folderId of folderIds) {
    const ids = await subtreeIds(folderId);
    if (ids.length === 0) continue;
    const files = await prisma.file.findMany({
      where: { folderId: { in: ids } },
      select: { storageKey: true },
    });
    await deleteObjects(files.map((file) => file.storageKey));
    // Nested folders and their files go with it through ON DELETE CASCADE.
    await prisma.folder.deleteMany({ where: { id: folderId } });
  }
}

async function parentIsActive(folderId: string | null): Promise<boolean> {
  if (!folderId) return false;
  const path = await folderPath(folderId);
  return path.length > 0 && path.every((entry) => entry.deletedAt === null);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Removes items that sat in trash past the retention period and uploads that never finished. */
export async function purgeExpired(): Promise<{ trashed: number; abandoned: number }> {
  const trashCutoff = new Date(Date.now() - TRASH_RETENTION_DAYS * DAY_MS);
  const pendingCutoff = new Date(Date.now() - PENDING_UPLOAD_TTL_MS);

  const [folders, files] = await Promise.all([
    prisma.folder.findMany({ where: { deletedAt: { lt: trashCutoff } }, select: { id: true } }),
    prisma.file.findMany({
      where: {
        OR: [
          { deletedAt: { lt: trashCutoff } },
          { status: 'PENDING', createdAt: { lt: pendingCutoff } },
        ],
      },
      select: { id: true, storageKey: true, status: true },
    }),
  ]);

  await deleteObjects(files.map((file) => file.storageKey));
  await prisma.file.deleteMany({ where: { id: { in: files.map((file) => file.id) } } });
  await purgeFolders(folders.map((folder) => folder.id));

  const abandoned = files.filter((file) => file.status === 'PENDING').length;
  return { trashed: folders.length + files.length - abandoned, abandoned };
}

export function schedulePurge(log: FastifyBaseLogger, everyMs = 60 * 60 * 1000): () => void {
  const run = () => {
    purgeExpired()
      .then((result) => {
        if (result.trashed || result.abandoned) log.info(result, 'purged expired items');
      })
      .catch((error: unknown) => log.error(error, 'purge failed'));
  };
  run();
  const timer = setInterval(run, everyMs);
  timer.unref();
  return () => clearInterval(timer);
}
