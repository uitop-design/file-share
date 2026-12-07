import { randomUUID } from 'node:crypto';
import argon2 from 'argon2';
import { prisma } from '../src/db.js';
import { newToken } from '../src/modules/shares/shares.service.js';
import { deleteObjects, ensureBucket, putObject } from '../src/storage.js';
import { csv, landscapePng, type Palette, text, textPdf } from './sample-files.js';

/** Every seeded date is counted back from this moment, so the demo never shows future activity. */
const SEED_NOW = new Date('2026-12-07T09:40:00+02:00');
const HOUR = 60 * 60 * 1000;
const MB = 1024 * 1024;

const ago = (days: number, hours = 0) => new Date(SEED_NOW.getTime() - (days * 24 + hours) * HOUR);

type Share = {
  password?: string;
  expiresInDays?: number;
  maxDownloads?: number;
  downloadCount?: number;
  createdDaysAgo: number;
};

type FileSpec = {
  kind: 'file';
  name: string;
  mimeType: string;
  body: () => Buffer;
  daysAgo: number;
  trashedDaysAgo?: number;
  shares?: Share[];
};

type FolderSpec = {
  kind: 'folder';
  name: string;
  daysAgo: number;
  trashedDaysAgo?: number;
  children: Node[];
};

type Node = FileSpec | FolderSpec;

const folder = (
  name: string,
  daysAgo: number,
  children: Node[],
  extra: Partial<FolderSpec> = {},
): FolderSpec => ({ kind: 'folder', name, daysAgo, children, ...extra });

const file = (
  name: string,
  mimeType: string,
  daysAgo: number,
  body: () => Buffer,
  extra: Partial<FileSpec> = {},
): FileSpec => ({ kind: 'file', name, mimeType, daysAgo, body, ...extra });

const png = 'image/png';
const pdf = 'application/pdf';
const md = 'text/markdown';
const csvType = 'text/csv';

const sunrise: Palette = {
  top: [41, 64, 120],
  bottom: [247, 180, 140],
  sun: [255, 236, 200],
  hills: [52, 84, 70],
};
const dusk: Palette = {
  top: [30, 24, 70],
  bottom: [214, 104, 120],
  sun: [255, 200, 160],
  hills: [40, 40, 66],
};
const noon: Palette = {
  top: [92, 160, 230],
  bottom: [200, 228, 250],
  sun: [255, 255, 235],
  hills: [74, 128, 72],
};
const autumn: Palette = {
  top: [120, 150, 190],
  bottom: [240, 210, 170],
  sun: [255, 240, 210],
  hills: [150, 96, 52],
};

const picture = (w: number, h: number, palette: Palette, seed: number) => () =>
  landscapePng(w, h, palette, seed);

const paragraphs = (topic: string, count: number) => () =>
  textPdf(
    topic,
    Array.from({ length: count }, (_, i) =>
      i % 8 === 0
        ? `${Math.floor(i / 8) + 1}. ${['Summary', 'Scope', 'Timeline', 'Budget', 'Risks', 'Next steps'][Math.floor(i / 8) % 6]}`
        : `Line ${i}: ${topic.toLowerCase()} details, owners and dates agreed with the team.`,
    ),
  );

const invoice = (number: string, client: string, amount: string) => () =>
  textPdf(`Invoice ${number}`, [
    `Bill to: ${client}`,
    'Issued: see document date',
    '',
    'Design and development services ............ ' + amount,
    'VAT 0% (reverse charge)',
    '',
    `Total due: ${amount}`,
    'Payment terms: 14 days',
  ]);

const salesCsv = (rows: number) => () =>
  csv(['date', 'region', 'product', 'units', 'revenue_eur'], rows, (i, rand) => [
    new Date(Date.UTC(2026, 6, 1) + (i % 92) * 86_400_000).toISOString().slice(0, 10),
    ['DACH', 'Nordics', 'Benelux', 'Iberia', 'Baltics'][i % 5] ?? 'DACH',
    ['Starter', 'Team', 'Business', 'Enterprise'][Math.floor(rand() * 4)] ?? 'Team',
    String(1 + Math.floor(rand() * 40)),
    (rand() * 9000 + 120).toFixed(2),
  ]);

const users: { name: string; email: string; quotaMb: number; tree: Node[] }[] = [
  {
    name: 'Anna Weber',
    email: 'anna.weber@example.com',
    quotaMb: 25,
    tree: [
      folder('Clients', 26, [
        file('Northwind proposal.pdf', pdf, 9, paragraphs('Northwind website proposal', 180), {
          shares: [
            {
              password: 'northwind',
              expiresInDays: 14,
              maxDownloads: 10,
              downloadCount: 3,
              createdDaysAgo: 8,
            },
          ],
        }),
        file('Acme kickoff notes.md', md, 15, () =>
          text(
            '# Acme kickoff\n\n- Goals: faster checkout\n- Owner: Anna\n- Next call in two weeks\n',
          ),
        ),
        folder('Contracts', 24, [
          file('Northwind MSA signed.pdf', pdf, 22, paragraphs('Master services agreement', 120)),
        ]),
      ]),
      folder('Design assets', 31, [
        file('hero-sunrise.png', png, 12, picture(1920, 1080, sunrise, 11), {
          shares: [{ expiresInDays: -2, downloadCount: 2, createdDaysAgo: 11 }],
        }),
        file('hero-dusk.png', png, 12, picture(1920, 1080, dusk, 12)),
        file('brand-colors.json', 'application/json', 30, () =>
          text(
            `${JSON.stringify({ primary: '#4f46e5', accent: '#f59e0b', ink: '#0f172a' }, null, 2)}\n`,
          ),
        ),
      ]),
      folder('Invoices', 63, [
        file(
          'INV-2026-118.pdf',
          pdf,
          37,
          invoice('INV-2026-118', 'Northwind GmbH', 'EUR 4,800.00'),
        ),
        file('INV-2026-119.pdf', pdf, 7, invoice('INV-2026-119', 'Acme Retail BV', 'EUR 2,150.00')),
        file(
          'INV-2026-120.pdf',
          pdf,
          4,
          invoice('INV-2026-120', 'Northwind GmbH', 'EUR 3,600.00'),
          {
            shares: [{ maxDownloads: 3, downloadCount: 3, createdDaysAgo: 4 }],
          },
        ),
      ]),
      folder('Photos', 45, [
        file('offsite-lake.png', png, 19, picture(1600, 1067, noon, 21)),
        file('offsite-hills.png', png, 19, picture(1600, 1067, autumn, 22)),
      ]),
      folder('Reports', 40, [
        file('sales-2026-q3.csv', csvType, 66, salesCsv(48_000)),
        file('sales-2026-q4-draft.csv', csvType, 1, salesCsv(21_000)),
      ]),
      folder('Old drafts', 90, [file('logo-v1.png', png, 88, picture(800, 800, dusk, 31))], {
        trashedDaysAgo: 3,
      }),
      file('Q4 roadmap.pdf', pdf, 0, paragraphs('Q4 product roadmap', 60), {
        shares: [{ downloadCount: 5, createdDaysAgo: 0 }],
      }),
      file('budget-2027.csv', csvType, 2, salesCsv(6_000)),
      file('cover-mountains.png', png, 5, picture(1600, 900, autumn, 41)),
      file('meeting-notes.md', md, 1, () =>
        text(
          '# Weekly sync\n\n1. Invoices sent\n2. Roadmap review on Friday\n3. Photos from offsite uploaded\n',
        ),
      ),
      file('team-photo-2025.png', png, 340, picture(1200, 800, noon, 51), { trashedDaysAgo: 1 }),
    ],
  },
  {
    name: 'Leo Martin',
    email: 'leo.martin@example.com',
    quotaMb: 10,
    tree: [
      folder('Lecture slides', 70, [
        file('Distributed systems 01.pdf', pdf, 64, paragraphs('Distributed systems: intro', 90)),
        file('Distributed systems 02.pdf', pdf, 57, paragraphs('Consensus and replication', 110)),
      ]),
      folder('Thesis', 120, [
        file('draft-v3.pdf', pdf, 6, paragraphs('Thesis draft v3', 240)),
        file('figures-mountains.png', png, 10, picture(1400, 900, noon, 61)),
      ]),
      file('cv-leo-martin.pdf', pdf, 14, paragraphs('Leo Martin - CV', 30), {
        shares: [{ expiresInDays: 30, createdDaysAgo: 14, downloadCount: 1 }],
      }),
      file('receipts.csv', csvType, 3, salesCsv(1_200)),
    ],
  },
  {
    name: 'Sofia Rossi',
    email: 'sofia.rossi@example.com',
    quotaMb: 5,
    tree: [
      folder('Recipes', 200, [
        file('focaccia.md', md, 180, () =>
          text('# Focaccia\n\n500 g flour, 400 ml water, 10 g salt, 4 g yeast, olive oil.\n'),
        ),
      ]),
      folder('Travel', 33, [
        file('amalfi-coast.png', png, 30, picture(1600, 1067, sunrise, 71)),
        file('boarding-pass.pdf', pdf, 32, paragraphs('Boarding pass NAP-BER', 12)),
      ]),
      file('packing-list.md', md, 34, () =>
        text('# Packing\n\n- Passport\n- Charger\n- Sunscreen\n'),
      ),
    ],
  },
];

let objectCount = 0;
let byteCount = 0;

async function createNode(ownerId: string, parentId: string | null, node: Node): Promise<void> {
  const createdAt = ago(node.daysAgo, (node.name.length % 7) + 1);
  const deletedAt = node.trashedDaysAgo === undefined ? null : ago(node.trashedDaysAgo, 2);

  if (node.kind === 'folder') {
    const created = await prisma.folder.create({
      data: { ownerId, parentId, name: node.name, createdAt, updatedAt: createdAt, deletedAt },
    });
    for (const child of node.children) await createNode(ownerId, created.id, child);
    return;
  }

  const id = randomUUID();
  const storageKey = `${ownerId}/${id}`;
  const body = node.body();
  await putObject(storageKey, body, node.mimeType);
  objectCount++;
  byteCount += body.length;

  await prisma.file.create({
    data: {
      id,
      ownerId,
      folderId: parentId,
      name: node.name,
      mimeType: node.mimeType,
      size: BigInt(body.length),
      storageKey,
      status: 'READY',
      createdAt,
      updatedAt: createdAt,
      deletedAt,
    },
  });

  for (const share of node.shares ?? []) {
    const shareCreated = ago(share.createdDaysAgo, 1);
    await prisma.shareLink.create({
      data: {
        fileId: id,
        token: newToken(),
        passwordHash: share.password ? await argon2.hash(share.password) : null,
        expiresAt:
          share.expiresInDays === undefined
            ? null
            : new Date(SEED_NOW.getTime() + share.expiresInDays * 24 * HOUR),
        maxDownloads: share.maxDownloads ?? null,
        downloadCount: share.downloadCount ?? 0,
        createdAt: shareCreated,
      },
    });
  }
}

async function main(): Promise<void> {
  await ensureBucket();

  const oldFiles = await prisma.file.findMany({ select: { storageKey: true } });
  await deleteObjects(oldFiles.map((f) => f.storageKey));
  await prisma.user.deleteMany();

  for (const [index, spec] of users.entries()) {
    const user = await prisma.user.create({
      data: {
        name: spec.name,
        email: spec.email,
        quotaBytes: BigInt(spec.quotaMb * MB),
        createdAt: ago(400 - index * 30),
      },
    });
    for (const node of spec.tree) await createNode(user.id, null, node);
  }

  console.log(
    `Seeded ${users.length} users and ${objectCount} files (${(byteCount / MB).toFixed(1)} MB in storage)`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
