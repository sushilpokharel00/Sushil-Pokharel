import { handleUpload } from '@vercel/blob/client';
import { createAuth } from './auth.js';

const fileBuckets = new Set(['avatars', 'user-post-images', 'support-attachments']);
const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];
const maximumUploadSize = 5 * 1024 * 1024;
const databaseUnavailableCodes = new Set([
  '08000', '08001', '08003', '08006', '53300', '57P03',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND',
]);

class UploadRequestError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

export function getAuthorizedUploadTarget(pathname, userId) {
  if (typeof pathname !== 'string' || typeof userId !== 'string') return null;
  const [bucket, ...pathParts] = pathname.split('/');
  const path = pathParts.join('/');
  if (
    !fileBuckets.has(bucket)
    || path.length > 200
    || !path.startsWith(`${userId}/`)
    || pathParts.some((part) => !part || part === '.' || part === '..' || part.includes('\\'))
  ) {
    return null;
  }
  return { bucket, path };
}

function isDatabaseUnavailable(error) {
  return databaseUnavailableCodes.has(error?.code)
    || databaseUnavailableCodes.has(error?.cause?.code);
}

export async function handleVercelUpload(request, env) {
  if (env.MIGRATION_FREEZE === 'true') {
    return Response.json(
      { error: 'The service is temporarily read-only for a planned migration.' },
      { status: 503 },
    );
  }
  if (!env.BLOB_READ_WRITE_TOKEN) {
    return Response.json({ error: 'File uploads are not configured.' }, { status: 503 });
  }

  let body;
  try {
    body = await request.clone().json();
  } catch {
    return Response.json({ error: 'Upload request must contain valid JSON.' }, { status: 400 });
  }

  try {
    const result = await handleUpload({
      request,
      body,
      token: env.BLOB_READ_WRITE_TOKEN,
      onBeforeGenerateToken: async (pathname) => {
        const session = await createAuth(env, request.url).api.getSession({ headers: request.headers });
        if (!session?.user) throw new UploadRequestError('Sign in to upload a file.', 401);
        if (session.user.banned) throw new UploadRequestError('This account is unavailable.', 403);
        if (session.user.forcePasswordReset) {
          throw new UploadRequestError('Reset your password before continuing.', 428);
        }

        const target = getAuthorizedUploadTarget(pathname, session.user.id);
        if (!target) {
          throw new UploadRequestError('Invalid file path.', 400);
        }

        return {
          allowedContentTypes: imageTypes,
          maximumSizeInBytes: target.bucket === 'avatars' ? 2 * 1024 * 1024 : maximumUploadSize,
          addRandomSuffix: false,
          allowOverwrite: true,
          validUntil: Date.now() + 10 * 60 * 1000,
          tokenPayload: session.user.id,
        };
      },
    });

    return Response.json(result);
  } catch (error) {
    if (error instanceof UploadRequestError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    if (isDatabaseUnavailable(error)) {
      console.error('Database temporarily unavailable during Blob upload authorization.', error);
      return Response.json(
        { error: 'The database is temporarily unavailable. Please try again shortly.' },
        { status: 503 },
      );
    }
    console.error('Vercel Blob client upload failed.', error);
    return Response.json(
      { error: 'The upload could not be completed. Please try again later.' },
      { status: 500 },
    );
  }
}
