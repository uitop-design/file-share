import cors from '@fastify/cors';
import Fastify, { type FastifyInstance } from 'fastify';
import { ZodError } from 'zod';
import { env } from './env.js';
import { AppError } from './errors.js';
import { filesRoutes } from './modules/files/files.routes.js';
import { foldersRoutes } from './modules/folders/folders.routes.js';
import { publicRoutes } from './modules/shares/public.routes.js';
import { sharesRoutes } from './modules/shares/shares.routes.js';
import { trashRoutes } from './modules/trash/trash.routes.js';
import { usersRoutes } from './modules/users/users.routes.js';

export function buildApp(): FastifyInstance {
  const app = Fastify({
    logger: { level: env.NODE_ENV === 'production' ? 'info' : 'debug' },
  });

  app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((origin) => origin.trim()),
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ZodError) {
      return reply.code(400).send({
        code: 'VALIDATION_ERROR',
        message: error.issues[0]?.message ?? 'Invalid request',
        issues: error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }
    if (error instanceof AppError) {
      return reply.code(error.status).send({ code: error.code, message: error.message });
    }
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status < 500) {
      return reply
        .code(status)
        .send({ code: 'VALIDATION_ERROR', message: (error as Error).message });
    }
    request.log.error(error);
    return reply.code(500).send({ code: 'INTERNAL', message: 'Something went wrong' });
  });

  app.get('/health', async () => ({ ok: true }));

  app.register(
    async (api) => {
      await api.register(usersRoutes);
      await api.register(foldersRoutes);
      await api.register(filesRoutes);
      await api.register(trashRoutes);
      await api.register(sharesRoutes);
      await api.register(publicRoutes);
    },
    { prefix: '/api' },
  );

  return app;
}
