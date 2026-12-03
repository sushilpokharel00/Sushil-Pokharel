import assert from 'node:assert/strict';
import test from 'node:test';
import { createPostgresDatabase, translateSql } from './postgres-d1.js';

test('translates D1 placeholders without changing quoted question marks', () => {
  assert.equal(
    translateSql(`SELECT '?' AS marker FROM profiles WHERE user_id = ? -- ?\nAND username = ?`),
    `SELECT '?' AS marker FROM profiles WHERE user_id = $1 -- ?\nAND username = $2`,
  );
});

test('translates INSERT OR IGNORE to PostgreSQL conflict handling', () => {
  assert.equal(
    translateSql('INSERT OR IGNORE INTO page_views (visitor_hash) VALUES (?)'),
    'INSERT INTO page_views (visitor_hash) VALUES ($1) ON CONFLICT DO NOTHING',
  );
});

test('quotes Better Auth camel-case columns for PostgreSQL', () => {
  assert.equal(
    translateSql('UPDATE "user" SET updatedAt = ? WHERE userId = ?'),
    'UPDATE "user" SET "updatedAt" = $1 WHERE "userId" = $2',
  );
});

test('converts the D1 integer ban flag to PostgreSQL boolean', async () => {
  let boundValues;
  const pool = {
    async query(_sql, values) {
      boundValues = values;
      return { rowCount: 1, rows: [], fields: [] };
    },
  };
  const database = createPostgresDatabase(pool);

  await database.prepare('UPDATE "user" SET banned = ?, banReason = ? WHERE id = ?')
    .bind(1, 'Banned by administrator', 'user-1').run();

  assert.deepEqual(boundValues, [true, 'Banned by administrator', 'user-1']);
});

test('adapts query results and update counts to the D1 result shape', async () => {
  const calls = [];
  const pool = {
    async query(sql, values) {
      calls.push({ sql, values });
      if (sql.startsWith('SELECT')) {
        return {
          rows: [{ count: '9', visitor_hash: '0009' }],
          fields: [
            { name: 'count', dataTypeID: 20 },
            { name: 'visitor_hash', dataTypeID: 25 },
          ],
        };
      }
      return { rowCount: 1, rows: [], fields: [] };
    },
  };
  const database = createPostgresDatabase(pool);

  const row = await database.prepare('SELECT COUNT(*) AS count FROM page_views WHERE viewed_on = ?')
    .bind('2026-01-01').first();
  const update = await database.prepare('DELETE FROM page_views WHERE viewed_on = ?')
    .bind('2026-01-01').run();

  assert.deepEqual(row, { count: 9, visitor_hash: '0009' });
  assert.deepEqual(update, { meta: { changes: 1 } });
  assert.deepEqual(calls, [
    { sql: 'SELECT COUNT(*) AS count FROM page_views WHERE viewed_on = $1', values: ['2026-01-01'] },
    { sql: 'DELETE FROM page_views WHERE viewed_on = $1', values: ['2026-01-01'] },
  ]);
});

test('runs D1 batches in a PostgreSQL transaction', async () => {
  const calls = [];
  const client = {
    async query(sql, values) {
      calls.push({ sql, values });
      return { rowCount: 1, rows: [], fields: [] };
    },
    release() {
      calls.push({ sql: 'RELEASE' });
    },
  };
  const pool = {
    async connect() {
      return client;
    },
  };
  const database = createPostgresDatabase(pool);

  await database.batch([
    database.prepare('UPDATE profiles SET username = ? WHERE user_id = ?').bind('newname', 'user-1'),
    database.prepare('DELETE FROM session WHERE "userId" = ?').bind('user-1'),
  ]);

  assert.deepEqual(calls.map(({ sql }) => sql), [
    'BEGIN',
    'UPDATE profiles SET username = $1 WHERE user_id = $2',
    'DELETE FROM session WHERE "userId" = $1',
    'COMMIT',
    'RELEASE',
  ]);
});
