import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { prisma } from '../../db.js';
import { AppError, notFound } from '../../errors.js';
import { shareDto, shareUnavailableReason } from '../../serializers.js';
import { presignDownload } from '../../storage.js';
import { activeFile } from '../files/files.service.js';

type ShareInput = {
  password?: string | undefined;
  expiresAt?: Date | undefined;
  maxDownloads?: number | undefined;
};

export function newToken(): string {
  return randomBytes(18).toString('base64url');
}

export async function createShare(ownerId: string, fileId: string, input: ShareInput) {
  await activeFile(ownerId, fileId);
  const share = await prisma.shareLink.create({
    data: {
      fileId,
      token: newToken(),
      passwordHash: input.password ? await argon2.hash(input.password) : null,
      expiresAt: input.expiresAt ?? null,
      maxDownloads: input.maxDownloads ?? null,
    },
  });
  return shareDto(share);
}

export async function listShares(ownerId: string, fileId?: string) {
  const shares = await prisma.shareLink.findMany({
    where: { fileId, file: { ownerId, deletedAt: null } },
    include: { file: { select: { name: true, size: true, mimeType: true } } },
    orderBy: { createdAt: 'desc' },
  });
  const now = new Date();
  return shares.map((share) => ({
    ...shareDto(share, now),
    file: { name: share.file.name, size: Number(share.file.size), mimeType: share.file.mimeType },
  }));
}

export async function revokeShare(ownerId: string, id: string) {
  const share = await prisma.shareLink.findFirst({ where: { id, file: { ownerId } } });
  if (!share) throw notFound('Share link');
  const revoked = await prisma.shareLink.update({
    where: { id },
    data: { revokedAt: share.revokedAt ?? new Date() },
  });
  return shareDto(revoked);
}

async function findPublicShare(token: string) {
  const share = await prisma.shareLink.findUnique({
    where: { token },
    include: { file: { include: { owner: { select: { name: true } } } } },
  });
  if (!share || share.file.deletedAt || share.file.status !== 'READY') {
    throw notFound('Share link');
  }
  const reason = shareUnavailableReason(share);
  if (reason) throw new AppError(410, 'SHARE_UNAVAILABLE', reason);
  return share;
}

/** What the public page shows before anyone downloads. Does not count as a download. */
export async function publicShareInfo(token: string) {
  const share = await findPublicShare(token);
  return {
    fileName: share.file.name,
    size: Number(share.file.size),
    mimeType: share.file.mimeType,
    sharedBy: share.file.owner.name,
    requiresPassword: share.passwordHash !== null,
    expiresAt: share.expiresAt,
    downloadsLeft:
      share.maxDownloads === null ? null : Math.max(share.maxDownloads - share.downloadCount, 0),
  };
}

/**
 * Checks the password and spends one download. The counter is bumped with a conditional
 * UPDATE, so two parallel requests cannot both take the last download.
 */
export async function redeemShare(token: string, password: string | undefined) {
  const share = await findPublicShare(token);

  if (share.passwordHash) {
    if (!password) throw new AppError(401, 'PASSWORD_REQUIRED', 'This link needs a password');
    if (!(await argon2.verify(share.passwordHash, password))) {
      throw new AppError(403, 'INVALID_PASSWORD', 'Wrong password');
    }
  }

  const claimed = await prisma.$executeRaw`
    UPDATE "ShareLink" SET "downloadCount" = "downloadCount" + 1
    WHERE id = ${share.id}::uuid
      AND "revokedAt" IS NULL
      AND ("expiresAt" IS NULL OR "expiresAt" > now())
      AND ("maxDownloads" IS NULL OR "downloadCount" < "maxDownloads")`;
  if (claimed === 0) {
    throw new AppError(410, 'SHARE_UNAVAILABLE', 'This link reached its download limit');
  }

  return { url: await presignDownload(share.file.storageKey, share.file.name, 'attachment') };
}
