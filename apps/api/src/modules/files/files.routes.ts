import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { currentUserId, idParams, nameSchema } from '../../http.js';
import {
  cancelUpload,
  completeUpload,
  createUpload,
  downloadUrl,
  trashFile,
  updateFile,
} from './files.service.js';

const uploadBody = z.object({
  name: nameSchema(200),
  size: z.number().int().nonnegative(),
  mimeType: z
    .string()
    .trim()
    .max(120)
    .regex(/^[\w.+-]+\/[\w.+-]+$/, 'Invalid MIME type')
    .catch('application/octet-stream'),
  folderId: z.uuid().nullable().default(null),
});

const updateBody = z
  .object({ name: nameSchema(200).optional(), folderId: z.uuid().nullable().optional() })
  .refine((body) => body.name !== undefined || body.folderId !== undefined, 'Nothing to update');

const downloadQuery = z.object({ inline: z.stringbool().default(false) });

export async function filesRoutes(app: FastifyInstance): Promise<void> {
  app.post('/uploads', async (request, reply) => {
    const upload = await createUpload(currentUserId(request), uploadBody.parse(request.body));
    return reply.code(201).send(upload);
  });

  app.post('/uploads/:id/complete', async (request) => {
    const { id } = idParams.parse(request.params);
    return completeUpload(currentUserId(request), id);
  });

  app.delete('/uploads/:id', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    await cancelUpload(currentUserId(request), id);
    return reply.code(204).send();
  });

  app.patch('/files/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return updateFile(currentUserId(request), id, updateBody.parse(request.body));
  });

  app.delete('/files/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return trashFile(currentUserId(request), id);
  });

  app.get('/files/:id/download', async (request) => {
    const { id } = idParams.parse(request.params);
    const { inline } = downloadQuery.parse(request.query);
    return downloadUrl(currentUserId(request), id, inline);
  });
}
