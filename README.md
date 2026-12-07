# File Share

Personal file storage for a small team. Each user keeps folders and files, uploads go straight
from the browser to S3-compatible storage through presigned URLs, and any file can be shared with a
link that has an optional password, expiry date and download limit.

## Features

- Folders and files per user: browse with breadcrumbs, create, rename, move
- Uploads through presigned `PUT` URLs with per-file progress, three in parallel, drag and drop
- Upload is confirmed by the API only after the object is in storage with the announced size
- Storage quota per user, checked before a presigned URL is handed out
- Image and PDF previews in the browser, image thumbnails in the list
- Share links with optional password (argon2id), expiry and download limit, revocable
- Public share page for recipients, no account needed
- Trash with restore, permanent delete and empty trash; items are purged after 30 days
- No login: pick one of the seeded users in the sidebar

## Demo screenshot

<img width="1440" alt="File Share screenshot" src="docs/screenshot.png" />

## Stack

- npm workspaces: `apps/api` and `apps/web`, Biome for lint and format
- API: Fastify 5, Prisma 7 + PostgreSQL, Zod, argon2
- Storage: MinIO through `@aws-sdk/client-s3` and `@aws-sdk/s3-request-presigner`
- Web: React 19, Vite, Tailwind CSS 4, TanStack Query, lucide icons
- TypeScript everywhere, Node 22

## Setup

```bash
cp .env.example .env
docker compose up -d       # Postgres on 5432, MinIO on 9000 (console on 9001)
npm install
npm run db:migrate
npm run db:seed            # 3 users, folders, sample files uploaded to MinIO, share links
npm run dev                # API on http://localhost:3000, web on http://localhost:5173
```

The API creates the bucket on startup if it does not exist. The compose file uses the community
`pgsty/minio` build, since upstream MinIO no longer publishes Docker images. Any S3-compatible
service works with the same variables.

Other scripts: `npm run build`, `npm run typecheck`, `npm run lint`, `npm run format`.

## Environment

| Variable             | Default                                              | Description                                        |
| -------------------- | ---------------------------------------------------- | -------------------------------------------------- |
| `DATABASE_URL`       | `postgresql://files:files@localhost:5432/file_share` | Postgres connection string                         |
| `PORT`               | `3000`                                               | API port                                           |
| `CORS_ORIGIN`        | `http://localhost:5173`                              | Allowed web origins, comma separated               |
| `MAX_UPLOAD_MB`      | `100`                                                | Largest single file accepted                       |
| `S3_ENDPOINT`        | `http://localhost:9000`                              | Storage endpoint used by the API                   |
| `S3_PUBLIC_ENDPOINT` | `http://localhost:9000`                              | Endpoint the browser reaches, used to sign URLs    |
| `S3_REGION`          | `us-east-1`                                          | Region for request signing                         |
| `S3_ACCESS_KEY`      | `minioadmin`                                         | Storage access key, also the MinIO root user       |
| `S3_SECRET_KEY`      | `minioadmin`                                         | Storage secret key, also the MinIO root password   |
| `S3_BUCKET`          | `file-share`                                         | Bucket for all objects                             |
| `WEB_PORT`           | `5173`                                               | Vite dev server port; `/api` is proxied to the API |
| `POSTGRES_PORT`      | `5432`                                               | Host port for Postgres in Docker Compose           |
| `MINIO_API_PORT`     | `9000`                                               | Host port for the MinIO S3 API                     |
| `MINIO_CONSOLE_PORT` | `9001`                                               | Host port for the MinIO console                    |

## Upload flow

1. `POST /api/uploads` with name, size and MIME type. The API checks the size limit and the quota,
   stores a `PENDING` file row and returns a presigned `PUT` URL valid for 15 minutes.
2. The browser sends the bytes directly to storage and reports progress from XHR upload events.
3. `POST /api/uploads/:id/complete` reads the object size with `HeadObject`. On a match the file
   becomes `READY`, on a mismatch the object and the row are removed.

Objects are stored as `<userId>/<fileId>`, so renames and moves never touch storage.

## Quota

- Used space is the sum of `READY` files, including files in trash, because they still occupy
  storage until trash is emptied.
- Pending uploads younger than one hour reserve their size too, so parallel uploads cannot
  overshoot the quota. Older pending rows are dropped by the hourly purge.

## Share links

| Setting        | Behaviour                                                                                    |
| -------------- | -------------------------------------------------------------------------------------------- |
| Password       | Hashed with argon2id, checked on every download                                              |
| Expiry         | Link returns `410 SHARE_UNAVAILABLE` after `expiresAt`                                       |
| Download limit | Counter is increased with a conditional `UPDATE`, so the last download cannot be taken twice |
| Revoke         | Sets `revokedAt`, the link stops working immediately                                         |

Opening the public page (`/s/<token>`) does not count as a download, only `POST /download` does.
Links stop working while their file is in trash.

## Trash

- Deleting a folder or file sets `deletedAt`. A trashed folder hides everything inside it, the
  contents are not touched and come back with the folder.
- Restore puts the item back in its old folder, or in the root if that folder is gone or still in
  trash. A clashing name gets a suffix, `report (1).pdf`.
- Permanent delete removes storage objects first, then the rows. Nested folders and files go with
  `ON DELETE CASCADE`.
- Items older than 30 days in trash are purged by an hourly job in the API process.

## API

All routes except `/api/users` and `/api/s/*` expect the acting user in the `x-user-id` header.

| Method   | Path                           | Body / query                                        |
| -------- | ------------------------------ | --------------------------------------------------- |
| `GET`    | `/api/users`                   | Users with `usedBytes` and `quotaBytes`             |
| `GET`    | `/api/users/:id`               | One user with usage                                 |
| `GET`    | `/api/browse`                  | `?folderId=` (empty for root): path, folders, files |
| `POST`   | `/api/folders`                 | `{ name, parentId? }`                               |
| `PATCH`  | `/api/folders/:id`             | `{ name?, parentId? }`                              |
| `DELETE` | `/api/folders/:id`             | Move folder to trash                                |
| `POST`   | `/api/uploads`                 | `{ name, size, mimeType, folderId? }`               |
| `POST`   | `/api/uploads/:id/complete`    | Confirm an upload                                   |
| `DELETE` | `/api/uploads/:id`             | Cancel a pending upload                             |
| `PATCH`  | `/api/files/:id`               | `{ name?, folderId? }`                              |
| `DELETE` | `/api/files/:id`               | Move file to trash                                  |
| `GET`    | `/api/files/:id/download`      | `?inline=true` for previews; returns `{ url }`      |
| `GET`    | `/api/trash`                   | Trashed folders and files                           |
| `POST`   | `/api/trash/:kind/:id/restore` | `kind` is `folder` or `file`                        |
| `DELETE` | `/api/trash/:kind/:id`         | Delete forever                                      |
| `DELETE` | `/api/trash`                   | Empty trash                                         |
| `GET`    | `/api/shares`                  | `?fileId=` to filter                                |
| `POST`   | `/api/files/:id/shares`        | `{ password?, expiresAt?, maxDownloads? }`          |
| `DELETE` | `/api/shares/:id`              | Revoke a link                                       |
| `GET`    | `/api/s/:token`                | Public link info                                    |
| `POST`   | `/api/s/:token/download`       | `{ password? }`; returns a presigned `{ url }`      |

Errors come back as `{ code, message }` with codes `VALIDATION_ERROR`, `USER_REQUIRED`,
`NOT_FOUND`, `NAME_TAKEN`, `INVALID_MOVE`, `QUOTA_EXCEEDED`, `FILE_TOO_LARGE`, `UPLOAD_INCOMPLETE`,
`SHARE_UNAVAILABLE`, `PASSWORD_REQUIRED` and `INVALID_PASSWORD`.

## Project structure

```
apps/
  api/
    prisma/            schema, migrations, seed and sample file generators
    src/
      modules/
        users/         users list, quota math
        folders/       browse, folder tree queries, unique names
        files/         presigned uploads, rename, move, download URLs
        trash/         restore, permanent delete, retention purge
        shares/        share links and public routes
      app.ts           Fastify instance, error handler, route registration
      storage.ts       S3 client and presigned URLs
  web/
    src/
      components/      sidebar, file browser, upload panel, dialogs, trash and links views
      lib/             API client, upload queue, formatting
      pages/           drive and public share page
```
