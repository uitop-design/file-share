import { buildApp } from './app.js';
import { prisma } from './db.js';
import { env } from './env.js';
import { schedulePurge } from './modules/trash/trash.service.js';
import { ensureBucket } from './storage.js';

const app = buildApp();

await ensureBucket();
const stopPurge = schedulePurge(app.log);
await app.listen({ port: env.PORT, host: '0.0.0.0' });

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    stopPurge();
    await app.close();
    await prisma.$disconnect();
    process.exit(0);
  });
}
