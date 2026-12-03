import assert from 'node:assert/strict';
import test from 'node:test';
import {
  constantTimeStringEqual,
  generateAdminOtp,
  hashAdminOtp,
  isRecentMfaSession,
} from './admin-password-reset.js';
import app from './index.js';

test('generates six-digit OTPs, including leading zeroes', () => {
  for (let index = 0; index < 100; index += 1) {
    assert.match(generateAdminOtp(), /^\d{6}$/);
  }
});

test('binds OTP hashes to the account and secret', async () => {
  const hash = await hashAdminOtp('user-1', '012345', 'a'.repeat(32));

  assert.equal(hash.length, 64);
  assert.equal(await hashAdminOtp('user-1', '012345', 'a'.repeat(32)), hash);
  assert.notEqual(await hashAdminOtp('user-2', '012345', 'a'.repeat(32)), hash);
  assert.notEqual(await hashAdminOtp('user-1', '012345', 'b'.repeat(32)), hash);
});

test('compares fixed-length digests without an early character exit', () => {
  assert.equal(constantTimeStringEqual('a'.repeat(64), 'a'.repeat(64)), true);
  assert.equal(constantTimeStringEqual('a'.repeat(64), `b${'a'.repeat(63)}`), false);
  assert.equal(constantTimeStringEqual('a'.repeat(64), 'short'), false);
});

test('requires a recent session created after the verified MFA factor', () => {
  const now = Date.parse('2026-12-03T12:00:00.000Z');
  const factorCreatedAt = '2026-12-03T11:00:00.000Z';

  assert.equal(isRecentMfaSession('2026-12-03T11:50:00.000Z', factorCreatedAt, now), true);
  assert.equal(isRecentMfaSession('2026-12-03T10:59:59.000Z', factorCreatedAt, now), false);
  assert.equal(isRecentMfaSession('2026-12-03T11:44:59.000Z', factorCreatedAt, now), false);
});

test('disables the email-based password reset endpoint', async () => {
  const response = await app.request(
    '/api/auth/request-password-reset',
    {
      method: 'POST',
      headers: {
        origin: 'https://example.com',
        'content-type': 'application/json',
      },
      body: JSON.stringify({ email: 'user@example.com' }),
    },
    { SITE_ORIGIN: 'https://example.com', ALLOWED_ORIGINS: '', MIGRATION_FREEZE: 'false' },
  );

  assert.equal(response.status, 410);
  assert.match((await response.json()).error, /one-time recovery code/);
});

test('rejects password recovery requests without a trusted browser origin', async () => {
  const response = await app.request(
    '/api/account/admin-password-reset',
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    },
    { SITE_ORIGIN: 'https://example.com', ALLOWED_ORIGINS: '', MIGRATION_FREEZE: 'false' },
  );

  assert.equal(response.status, 403);
});
