import type { FastifyBaseLogger } from 'fastify';
import { prisma } from '../../db.js';
import { deleteObjects } from '../../storage.js';
import { PENDING_UPLOAD_TTL_MS } from '../users/quota.js';
import { purgeFolders, TRASH_RETENTION_DAYS } from './trash.service.js';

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
