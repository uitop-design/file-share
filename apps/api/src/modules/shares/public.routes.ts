import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { publicShareInfo, redeemShare } from './shares.service.js';

const tokenParams = z.object({ token: z.string().regex(/^[\w-]{16,64}$/) });
const downloadBody = z.object({ password: z.string().max(128).optional() }).default({});

/** Routes for people who received a link. They do not need the x-user-id header. */
export async function publicRoutes(app: FastifyInstance): Promise<void> {
  app.get('/s/:token', async (request) => {
    const { token } = tokenParams.parse(request.params);
    return publicShareInfo(token);
  });

  app.post('/s/:token/download', async (request) => {
    const { token } = tokenParams.parse(request.params);
    const { password } = downloadBody.parse(request.body ?? {});
    return redeemShare(token, password);
  });
}
