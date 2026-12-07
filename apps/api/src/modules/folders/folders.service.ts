import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import type { Folder } from '../../generated/prisma/client.js';
import { fileDto, folderDto } from '../../serializers.js';
import { presignDownload } from '../../storage.js';
import { folderPath, type PathEntry, siblingNames, subtreeIds } from './tree.js';

/** A folder the user can open: it exists, belongs to them and nothing on its path is in trash. */
export async function activeFolder(
  ownerId: string,
  folderId: string,
): Promise<{ folder: Folder; path: PathEntry[] }> {
  const folder = await prisma.folder.findFirst({ where: { id: folderId, ownerId } });
  if (!folder) throw notFound('Folder');
  const path = await folderPath(folderId);
  if (path.some((entry) => entry.deletedAt !== null)) throw notFound('Folder');
  return { folder, path };
}

export async function browse(ownerId: string, folderId: string | null) {
  const current = folderId ? await activeFolder(ownerId, folderId) : null;

  const [folders, files] = await Promise.all([
    prisma.folder.findMany({
      where: { ownerId, parentId: folderId, deletedAt: null },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            children: { where: { deletedAt: null } },
            files: { where: { deletedAt: null, status: 'READY' } },
          },
        },
      },
    }),
    prisma.file.findMany({
      where: { ownerId, folderId, deletedAt: null, status: 'READY' },
      orderBy: { name: 'asc' },
    }),
  ]);

  return {
    folder: current ? folderDto(current.folder) : null,
    path: (current?.path ?? []).map(({ id, name }) => ({ id, name })),
    folders: folders.map((folder) => ({
      ...folderDto(folder),
      itemCount: folder._count.children + folder._count.files,
    })),
    files: await Promise.all(
      files.map(async (file) => ({
        ...fileDto(file),
        thumbnailUrl: file.mimeType.startsWith('image/')
          ? await presignDownload(file.storageKey, file.name, 'inline')
          : null,
      })),
    ),
  };
}

export async function createFolder(ownerId: string, name: string, parentId: string | null) {
  if (parentId) await activeFolder(ownerId, parentId);
  await assertNameFree(ownerId, parentId, name);
  const folder = await prisma.folder.create({ data: { ownerId, parentId, name } });
  return folderDto(folder);
}

export async function updateFolder(
  ownerId: string,
  id: string,
  input: { name?: string; parentId?: string | null },
) {
  const { folder } = await activeFolder(ownerId, id);
  const parentId = input.parentId === undefined ? folder.parentId : input.parentId;
  const name = input.name ?? folder.name;

  if (parentId !== folder.parentId && parentId !== null) {
    await activeFolder(ownerId, parentId);
    const subtree = await subtreeIds(id);
    if (subtree.includes(parentId)) {
      throw new AppError(409, 'INVALID_MOVE', 'A folder cannot be moved into itself');
    }
  }
  await assertNameFree(ownerId, parentId, name, id);

  const updated = await prisma.folder.update({ where: { id }, data: { name, parentId } });
  return folderDto(updated);
}

/** Moves the folder to trash. Everything inside stays untouched and hides together with it. */
export async function trashFolder(ownerId: string, id: string) {
  await activeFolder(ownerId, id);
  const folder = await prisma.folder.update({ where: { id }, data: { deletedAt: new Date() } });
  return folderDto(folder);
}

async function assertNameFree(
  ownerId: string,
  parentId: string | null,
  name: string,
  excludeId?: string,
): Promise<void> {
  const names = await siblingNames(ownerId, parentId, 'folder', excludeId);
  if (names.some((taken) => taken.toLowerCase() === name.toLowerCase())) {
    throw new AppError(409, 'NAME_TAKEN', `A folder named "${name}" already exists here`);
  }
}
