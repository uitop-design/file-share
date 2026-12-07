import { randomUUID } from 'node:crypto';
import { prisma } from '../../db.js';
import { env } from '../../env.js';
import { AppError, notFound } from '../../errors.js';
import type { File } from '../../generated/prisma/client.js';
import { fileDto } from '../../serializers.js';
import { deleteObjects, objectSize, presignDownload, presignUpload } from '../../storage.js';
import { activeFolder } from '../folders/folders.service.js';
import { siblingNames, uniqueName } from '../folders/tree.js';
import { assertFits } from '../users/quota.js';

type UploadRequest = { name: string; size: number; mimeType: string; folderId: string | null };

/**
 * Step one of an upload: reserves quota, stores a pending row and hands out a presigned PUT URL.
 * The browser sends the bytes straight to storage, the API never proxies file contents.
 */
export async function createUpload(ownerId: string, input: UploadRequest) {
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  if (input.size > maxBytes) {
    throw new AppError(413, 'FILE_TOO_LARGE', `Files up to ${env.MAX_UPLOAD_MB} MB are accepted`);
  }
  if (input.folderId) await activeFolder(ownerId, input.folderId);
  await assertFits(ownerId, input.size);

  const id = randomUUID();
  const file = await prisma.file.create({
    data: {
      id,
      ownerId,
      folderId: input.folderId,
      name: input.name,
      mimeType: input.mimeType,
      size: BigInt(input.size),
      storageKey: `${ownerId}/${id}`,
    },
  });

  return {
    file: fileDto(file),
    uploadUrl: await presignUpload(file.storageKey, file.mimeType, input.size),
  };
}

/** Step two: checks that the object landed with the announced size and marks the file ready. */
export async function completeUpload(ownerId: string, id: string) {
  const file = await prisma.file.findFirst({ where: { id, ownerId, status: 'PENDING' } });
  if (!file) throw notFound('Upload');

  const stored = await objectSize(file.storageKey);
  if (stored === null) {
    throw new AppError(409, 'UPLOAD_INCOMPLETE', 'The file has not reached storage yet');
  }
  if (stored !== Number(file.size)) {
    await discardUpload(file);
    throw new AppError(409, 'UPLOAD_INCOMPLETE', 'Stored size does not match the announced size');
  }

  // Another upload may have taken the name while this one was in flight.
  const taken = await siblingNames(ownerId, file.folderId, 'file');
  const now = new Date();
  const ready = await prisma.file.update({
    where: { id },
    data: { status: 'READY', name: uniqueName(file.name, taken), createdAt: now, updatedAt: now },
  });
  return fileDto(ready);
}

export async function cancelUpload(ownerId: string, id: string): Promise<void> {
  const file = await prisma.file.findFirst({ where: { id, ownerId, status: 'PENDING' } });
  if (!file) throw notFound('Upload');
  await discardUpload(file);
}

async function discardUpload(file: File): Promise<void> {
  await deleteObjects([file.storageKey]);
  await prisma.file.delete({ where: { id: file.id } });
}

/** A ready file outside of trash whose folder chain is not in trash either. */
export async function activeFile(ownerId: string, id: string): Promise<File> {
  const file = await prisma.file.findFirst({
    where: { id, ownerId, status: 'READY', deletedAt: null },
  });
  if (!file) throw notFound('File');
  if (file.folderId) await activeFolder(ownerId, file.folderId);
  return file;
}

export async function updateFile(
  ownerId: string,
  id: string,
  input: { name?: string; folderId?: string | null },
) {
  const file = await activeFile(ownerId, id);
  const folderId = input.folderId === undefined ? file.folderId : input.folderId;
  const name = input.name ?? file.name;
  if (folderId) await activeFolder(ownerId, folderId);

  const taken = await siblingNames(ownerId, folderId, 'file', id);
  if (taken.some((other) => other.toLowerCase() === name.toLowerCase())) {
    throw new AppError(409, 'NAME_TAKEN', `A file named "${name}" already exists here`);
  }

  const updated = await prisma.file.update({ where: { id }, data: { name, folderId } });
  return fileDto(updated);
}

export async function trashFile(ownerId: string, id: string) {
  await activeFile(ownerId, id);
  const file = await prisma.file.update({ where: { id }, data: { deletedAt: new Date() } });
  return fileDto(file);
}

export async function downloadUrl(ownerId: string, id: string, inline: boolean) {
  const file = await activeFile(ownerId, id);
  return {
    url: await presignDownload(file.storageKey, file.name, inline ? 'inline' : 'attachment'),
  };
}
