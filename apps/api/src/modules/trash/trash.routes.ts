import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { currentUserId } from '../../http.js';
import { deleteForever, emptyTrash, listTrash, restore } from './trash.service.js';

const itemParams = z.object({ kind: z.enum(['folder', 'file']), id: z.uuid() });

export async function trashRoutes(app: FastifyInstance): Promise<void> {
  app.get('/trash', async (request) => listTrash(currentUserId(request)));

  app.post('/trash/:kind/:id/restore', async (request) => {
    const { kind, id } = itemParams.parse(request.params);
    return restore(currentUserId(request), kind, id);
  });

  app.delete('/trash/:kind/:id', async (request, reply) => {
    const { kind, id } = itemParams.parse(request.params);
    await deleteForever(currentUserId(request), kind, id);
    return reply.code(204).send();
  });

  app.delete('/trash', async (request) => emptyTrash(currentUserId(request)));
}
