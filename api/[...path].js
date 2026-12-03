import { Pool } from 'pg';
import app from '../worker/src/index.js';
import { createPostgresDatabase } from '../worker/src/postgres-d1.js';
import { createVercelFiles } from '../worker/src/vercel-files.js';
import { handleVercelUpload } from '../worker/src/vercel-upload.js';

let pool;
let database;
let files;

function getEnvironment() {
  if (!process.env.POSTGRES_URL) {
    throw new Error('POSTGRES_URL is not configured.');
  }
  if (!process.env.BETTER_AUTH_SECRET) {
    throw new Error('BETTER_AUTH_SECRET is not configured.');
  }

  if (!pool) {
    pool = new Pool({
      connectionString: process.env.POSTGRES_URL,
      max: 5,
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 5_000,
      allowExitOnIdle: true,
    });
    database = createPostgresDatabase(pool);
    files = createVercelFiles();
  }

  return {
    ...process.env,
    DB: database,
    FILES: files,
  };
}

export default {
  async fetch(request) {
    try {
      const env = getEnvironment();
      if (new URL(request.url).pathname === '/api/files/upload' && request.method === 'POST') {
        return await handleVercelUpload(request, env);
      }
      return await app.fetch(request, env);
    } catch (error) {
      console.error('Vercel API initialization failed.', error);
      return Response.json(
        { error: 'The service is temporarily unavailable. Please try again later.' },
        { status: 503 },
      );
    }
  },
};
