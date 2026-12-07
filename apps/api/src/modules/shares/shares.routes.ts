import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { currentUserId, idParams } from '../../http.js';
import { createShare, listShares, revokeShare } from './shares.service.js';

const createBody = z.object({
  password: z.string().min(4).max(128).optional(),
  expiresAt: z.coerce
    .date()
    .refine((date) => date > new Date(), 'Expiry must be in the future')
    .optional(),
  maxDownloads: z.number().int().min(1).max(10_000).optional(),
});

const listQuery = z.object({ fileId: z.uuid().optional() });

export async function sharesRoutes(app: FastifyInstance): Promise<void> {
  app.get('/shares', async (request) => {
    const { fileId } = listQuery.parse(request.query);
    return listShares(currentUserId(request), fileId);
  });

  app.post('/files/:id/shares', async (request, reply) => {
    const { id } = idParams.parse(request.params);
    const share = await createShare(currentUserId(request), id, createBody.parse(request.body));
    return reply.code(201).send(share);
  });

  app.delete('/shares/:id', async (request) => {
    const { id } = idParams.parse(request.params);
    return revokeShare(currentUserId(request), id);
  });
}
