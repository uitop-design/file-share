import type { FastifyRequest } from 'fastify';
import { z } from 'zod';
import { AppError } from './errors.js';

const userIdHeader = z.uuid();

/** The UI sends the picked user in `x-user-id`. There is no auth, the header just scopes queries. */
export function currentUserId(request: FastifyRequest): string {
  const parsed = userIdHeader.safeParse(request.headers['x-user-id']);
  if (!parsed.success) {
    throw new AppError(401, 'USER_REQUIRED', 'Send the acting user in the x-user-id header');
  }
  return parsed.data;
}

export const idParams = z.object({ id: z.uuid() });

/** File and folder names: trimmed, no path separators, no control characters. */
export const nameSchema = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(max)
    // biome-ignore lint/suspicious/noControlCharactersInRegex: rejecting control characters on purpose
    .refine((value) => !/[\\/\u0000-\u001f]/.test(value), 'Name cannot contain / or \\')
    .refine((value) => value !== '.' && value !== '..', 'Name is reserved');
