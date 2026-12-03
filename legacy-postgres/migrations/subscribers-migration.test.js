import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const legacyPostgresDir = new URL('../', import.meta.url);
const migration = await readFile(new URL('migrations/20261101160253_use_subscribers_table.sql', legacyPostgresDir), 'utf8');

test('historical newsletter migration preserves data and keeps the table private', () => {
  assert.match(migration, /alter table public\.newsletter_subscribers rename to subscribers/i);
  assert.match(migration, /alter table public\.subscribers enable row level security/i);
  assert.match(migration, /revoke all on public\.subscribers from anon, authenticated/i);
});
