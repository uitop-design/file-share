import { prisma } from '../../db.js';
import { AppError } from '../../errors.js';

/** Pending uploads hold their space for this long, then stop counting against the quota. */
export const PENDING_UPLOAD_TTL_MS = 60 * 60 * 1000;

/** Bytes used by ready files, trash included, since trashed files still sit in storage. */
export async function usedBytes(ownerId: string): Promise<number> {
  const result = await prisma.file.aggregate({
    where: { ownerId, status: 'READY' },
    _sum: { size: true },
  });
  return Number(result._sum.size ?? 0n);
}

export async function usedBytesByUser(): Promise<Map<string, number>> {
  const rows = await prisma.file.groupBy({
    by: ['ownerId'],
    where: { status: 'READY' },
    _sum: { size: true },
  });
  return new Map(rows.map((row) => [row.ownerId, Number(row._sum.size ?? 0n)]));
}

/** Throws when `size` more bytes would not fit next to ready files and fresh pending uploads. */
export async function assertFits(ownerId: string, size: number): Promise<void> {
  const [user, reserved] = await Promise.all([
    prisma.user.findUnique({ where: { id: ownerId } }),
    prisma.file.aggregate({
      where: {
        ownerId,
        OR: [
          { status: 'READY' },
          { status: 'PENDING', createdAt: { gt: new Date(Date.now() - PENDING_UPLOAD_TTL_MS) } },
        ],
      },
      _sum: { size: true },
    }),
  ]);
  if (!user) throw new AppError(404, 'NOT_FOUND', 'User not found');

  const free = Number(user.quotaBytes) - Number(reserved._sum.size ?? 0n);
  if (size > free) {
    throw new AppError(
      409,
      'QUOTA_EXCEEDED',
      `Not enough space: ${formatBytes(size)} needed, ${formatBytes(Math.max(free, 0))} free`,
    );
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(1)} ${units[unit]}`;
}
