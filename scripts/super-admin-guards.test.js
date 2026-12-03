import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const sources = {
  worker: await readFile(new URL('worker/src/index.js', root), 'utf8'),
  auth: await readFile(new URL('src/lib/auth-client.js', root), 'utf8'),
  adminPage: await readFile(new URL('src/AdminPage.jsx', root), 'utf8'),
};

test('admin Worker actions require the admin role and verified MFA', () => {
  assert.match(sources.worker, /current\.user\.role !== 'admin'/);
  assert.match(sources.worker, /current\.user\.twoFactorEnabled/);
});

test('admin dashboard checks the authenticated Better Auth user role and MFA', () => {
  assert.match(sources.auth, /return user\?\.role === 'admin'/);
  assert.match(sources.adminPage, /isSuperAdmin\(user\)/);
  assert.match(sources.adminPage, /if \(!user\.twoFactorEnabled\)/);
});
