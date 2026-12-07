import { prisma } from '../../db.js';

export type PathEntry = {
  id: string;
  name: string;
  parentId: string | null;
  deletedAt: Date | null;
};

/** The folder and all its ancestors, ordered from the root down to the folder itself. */
export async function folderPath(folderId: string): Promise<PathEntry[]> {
  const rows = await prisma.$queryRaw<(PathEntry & { depth: number })[]>`
    WITH RECURSIVE chain AS (
      SELECT id, name, "parentId", "deletedAt", 0 AS depth FROM "Folder" WHERE id = ${folderId}::uuid
      UNION ALL
      SELECT f.id, f.name, f."parentId", f."deletedAt", chain.depth + 1
      FROM "Folder" f JOIN chain ON f.id = chain."parentId"
    )
    SELECT id, name, "parentId", "deletedAt", depth FROM chain ORDER BY depth DESC`;
  return rows.map(({ depth: _depth, ...entry }) => entry);
}

/** Ids of the folder and every folder nested in it, at any depth. */
export async function subtreeIds(folderId: string): Promise<string[]> {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    WITH RECURSIVE tree AS (
      SELECT id FROM "Folder" WHERE id = ${folderId}::uuid
      UNION ALL
      SELECT f.id FROM "Folder" f JOIN tree ON f."parentId" = tree.id
    )
    SELECT id FROM tree`;
  return rows.map((row) => row.id);
}

/**
 * Picks a free name among siblings: `report.pdf` becomes `report (1).pdf` when taken.
 * Comparison ignores case, like most desktop file managers do.
 */
export function uniqueName(name: string, taken: string[]): string {
  const lower = new Set(taken.map((value) => value.toLowerCase()));
  if (!lower.has(name.toLowerCase())) return name;

  const dot = name.lastIndexOf('.');
  const hasExt = dot > 0;
  const base = hasExt ? name.slice(0, dot) : name;
  const ext = hasExt ? name.slice(dot) : '';
  for (let n = 1; ; n++) {
    const candidate = `${base} (${n})${ext}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}

/** Names of active folders and files directly inside `folderId` (null = root). */
export async function siblingNames(
  ownerId: string,
  folderId: string | null,
  kind: 'folder' | 'file',
  excludeId?: string,
): Promise<string[]> {
  const where = { ownerId, deletedAt: null, NOT: excludeId ? { id: excludeId } : undefined };
  if (kind === 'folder') {
    const folders = await prisma.folder.findMany({
      where: { ...where, parentId: folderId },
      select: { name: true },
    });
    return folders.map((f) => f.name);
  }
  const files = await prisma.file.findMany({
    where: { ...where, folderId, status: 'READY' },
    select: { name: true },
  });
  return files.map((f) => f.name);
}
