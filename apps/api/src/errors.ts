export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'USER_REQUIRED'
  | 'NOT_FOUND'
  | 'NAME_TAKEN'
  | 'INVALID_MOVE'
  | 'QUOTA_EXCEEDED'
  | 'FILE_TOO_LARGE'
  | 'UPLOAD_INCOMPLETE'
  | 'SHARE_UNAVAILABLE'
  | 'PASSWORD_REQUIRED'
  | 'INVALID_PASSWORD';

export class AppError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found`);
