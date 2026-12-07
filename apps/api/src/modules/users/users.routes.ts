import type { FastifyInstance } from 'fastify';
import { prisma } from '../../db.js';
import { notFound } from '../../errors.js';
import { idParams } from '../../http.js';
import { userDto } from '../../serializers.js';
import { usedBytes, usedBytesByUser } from './quota.js';

export async function usersRoutes(app: FastifyInstance): Promise<void> {
  app.get('/users', async () => {
    const [users, usage] = await Promise.all([
      prisma.user.findMany({ orderBy: { createdAt: 'asc' } }),
      usedBytesByUser(),
    ]);
    return users.map((user) => userDto(user, usage.get(user.id) ?? 0));
  });

  app.get('/users/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw notFound('User');
    return userDto(user, await usedBytes(id));
  });
}
