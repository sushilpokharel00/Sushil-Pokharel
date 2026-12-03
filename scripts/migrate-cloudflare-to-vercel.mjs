import { put } from '@vercel/blob';
import { spawnSync } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { Pool } from 'pg';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
config({ path: join(root, '.env.local') });
const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const d1Name = 'sushil-pokharel';
const r2Name = 'sushil-pokharel-files';
const pageSize = 50;
const tables = [
  'user',
  'account',
  'verification',
  'twoFactor',
  'site_settings',
  'profiles',
  'user_posts',
  'announcements',
  'subscribers',
  'newsletter_campaigns',
  'user_activity',
  'page_views',
  'support_requests',
  'admin_audit_log',
];
const booleanColumns = new Map([
  ['user', new Set(['emailVerified', 'twoFactorEnabled', 'banned', 'forcePasswordReset'])],
  ['twoFactor', new Set(['verified'])],
]);
const imageContentTypes = new Map([
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'],
  ['.webp', 'image/webp'],
]);

function runWrangler(args, { encoding = 'utf8' } = {}) {
  const result = spawnSync(process.execPath, [wrangler, ...args], {
    cwd: root,
    encoding,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
  });
  if (result.error) throw new Error('Could not start Wrangler. Install project dependencies and authenticate with Cloudflare.');
  if (result.status !== 0) throw new Error('Wrangler failed. Confirm Cloudflare access and the configured D1/R2 resources.');
  return result.stdout;
}

function parseWranglerJson(output) {
  const firstJsonCharacter = Math.min(
    ...['[', '{'].map((character) => {
      const position = output.indexOf(character);
      return position < 0 ? Number.POSITIVE_INFINITY : position;
    }),
  );
  if (!Number.isFinite(firstJsonCharacter)) throw new Error('Wrangler returned an invalid D1 export response.');
  const parsed = JSON.parse(output.slice(firstJsonCharacter));
  const result = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!result?.success || !Array.isArray(result.results)) {
    throw new Error('Wrangler did not return a successful D1 query result.');
  }
  return result.results;
}

function queryD1(sql) {
  return parseWranglerJson(runWrangler([
    'd1', 'execute', d1Name, '--remote', '--json', '--command', sql,
  ]));
}

function quoteIdentifier(identifier) {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(identifier)) {
    throw new Error('Unexpected database identifier in D1 export.');
  }
  return `"${identifier}"`;
}

function toPostgresRow(table, row) {
  const booleans = booleanColumns.get(table) ?? new Set();
  return Object.fromEntries(
    Object.entries(row).map(([column, value]) => {
      if (!booleans.has(column) || value === null) return [column, value];
      if (value === true || value === 1 || value === '1') return [column, true];
      if (value === false || value === 0 || value === '0') return [column, false];
      throw new Error(`D1 returned an invalid boolean value for ${table}.${column}.`);
    }),
  );
}

async function* exportTable(table) {
  for (let offset = 0; ; offset += pageSize) {
    const rows = queryD1(
      `SELECT * FROM ${quoteIdentifier(table)} ORDER BY 1 LIMIT ${pageSize} OFFSET ${offset}`,
    );
    if (rows.length === 0) return;
    yield rows;
    if (rows.length < pageSize) return;
  }
}

async function uploadReferencedFiles() {
  const rows = queryD1(`
    SELECT 'avatars' AS bucket, avatar_path AS path FROM profiles WHERE avatar_path IS NOT NULL
    UNION ALL
    SELECT 'user-post-images' AS bucket, featured_image_path AS path
      FROM user_posts WHERE featured_image_path IS NOT NULL
    UNION ALL
    SELECT 'support-attachments' AS bucket, attachment_path AS path
      FROM support_requests WHERE attachment_path IS NOT NULL
  `);
  const uniqueFiles = new Map(
    rows.map(({ bucket, path }) => [`${bucket}/${path}`, { bucket, path }]),
  );
  const temporaryDirectory = await mkdtemp(join(tmpdir(), 'sushil-vercel-migration-'));
  let fileIndex = 0;

  try {
    for (const [pathname, file] of uniqueFiles) {
      if (pathname.split('/').some((part) => part === '.' || part === '..')) {
        throw new Error('D1 contains a file path that cannot be migrated safely.');
      }
      const sourceKey = `${file.bucket}/${file.path}`;
      const outputPath = join(temporaryDirectory, `${fileIndex}${extname(file.path) || '.bin'}`);
      fileIndex += 1;
      runWrangler([
        'r2', 'object', 'get', `${r2Name}/${sourceKey}`, '--remote', '--file', outputPath,
      ]);
      const fileInfo = await stat(outputPath);
      if (fileInfo.size === 0) throw new Error(`R2 returned an empty object for ${sourceKey}.`);

      try {
        await put(pathname, createReadStream(outputPath), {
          access: 'private',
          allowOverwrite: true,
          contentType: imageContentTypes.get(extname(file.path).toLowerCase()) ?? 'application/octet-stream',
        });
      } catch (error) {
        throw new Error(`Could not migrate a referenced file from R2 to private Blob storage: ${error.message}`);
      }
    }
  } finally {
    await rm(temporaryDirectory, { recursive: true, force: true });
  }

  return uniqueFiles.size;
}

async function ensureTargetIsEmpty(pool) {
  for (const table of [...tables, 'session']) {
    const sql = table === 'site_settings'
      ? 'SELECT COUNT(*)::int AS count FROM site_settings WHERE id <> 1'
      : `SELECT COUNT(*)::int AS count FROM ${quoteIdentifier(table)}`;
    const { rows } = await pool.query(sql);
    if (rows[0].count !== 0) {
      throw new Error(`Target table "${table}" is not empty. Refusing to overwrite existing Vercel data.`);
    }
  }
}

async function insertRows(client, table, sourceRows) {
  if (sourceRows.length === 0) return;
  const rows = sourceRows.map((row) => toPostgresRow(table, row));
  const columns = Object.keys(rows[0]);
  const identifiers = columns.map(quoteIdentifier);
  const values = [];
  const valueGroups = rows.map((row) => `(${columns.map((column) => {
    values.push(row[column]);
    return `$${values.length}`;
  }).join(', ')})`);
  const updates = table === 'site_settings'
    ? ` ON CONFLICT (id) DO UPDATE SET ${identifiers
      .filter((identifier) => identifier !== '"id"')
      .map((identifier) => `${identifier} = EXCLUDED.${identifier}`)
      .join(', ')}`
    : '';
  await client.query(
    `INSERT INTO ${quoteIdentifier(table)} (${identifiers.join(', ')}) VALUES ${valueGroups.join(', ')}${updates}`,
    values,
  );
}

async function importTables(pool) {
  const client = await pool.connect();
  const counts = {};
  try {
    await client.query('BEGIN');
    for (const table of tables) {
      let count = 0;
      for await (const rows of exportTable(table)) {
        await insertRows(client, table, rows);
        count += rows.length;
      }
      counts[table] = count;
    }

    for (const table of ['user_activity', 'page_views', 'admin_audit_log']) {
      await client.query(
        `SELECT setval(pg_get_serial_sequence($1, 'id'), COALESCE(MAX(id), 1), MAX(id) IS NOT NULL) FROM ${quoteIdentifier(table)}`,
        [table],
      );
    }
    await client.query('DELETE FROM session');
    await client.query('COMMIT');
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('Target database rollback failed.', rollbackError);
    }
    throw error;
  } finally {
    client.release();
  }
  return counts;
}

async function main() {
  if (!process.env.POSTGRES_URL || !process.env.BLOB_READ_WRITE_TOKEN) {
    throw new Error('Set POSTGRES_URL and BLOB_READ_WRITE_TOKEN before starting the migration.');
  }

  const pool = new Pool({
    connectionString: process.env.POSTGRES_URL,
    max: 2,
    connectionTimeoutMillis: 5_000,
  });
  try {
    await ensureTargetIsEmpty(pool);
    const fileCount = await uploadReferencedFiles();
    const counts = await importTables(pool);
    console.log(JSON.stringify({
      importedRows: counts,
      migratedPrivateFiles: fileCount,
      sessionsImported: 0,
    }, null, 2));
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error('Cloudflare-to-Vercel migration failed.', error.message);
  process.exitCode = 1;
});
