import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { currentUserId, idParams, nameSchema } from '../../http.js';
import { browse, createFolder, trashFolder, updateFolder } from './folders.service.js';

const browseQuery = z.object({ folderId: z.uuid().optional() });

const createBody = z.object({
  name: nameSchema(120),
  parentId: z.uuid().nullable().default(null),
});

const updateBody = z
  .object({ name: nameSchema(120).optional(), parentId: z.uuid().nullable().optional() })
  .refine((body) => body.name !== undefined || body.parentId !== undefined, 'Nothing to update');

export async function foldersRoutes(app: FastifyInstance): Promise<void> {
  app.get('/browse', async (request) => {
    const { folderId } = browseQuery.parse(request.query);
    return browse(currentUserId(request), folderId ?? null);
  });

  app.post('/folders', async (request, reply) => {
    const body = createBody.parse(request.body);
    const folder = await createFolder(currentUserId(request), body.name, body.parentId);
    return reply.code(201).send(folder);
  });

  app.patch('/folders/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return updateFolder(currentUserId(request), id, updateBody.parse(request.body));
  });

  app.delete('/folders/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return trashFolder(currentUserId(request), id);
  });
}
