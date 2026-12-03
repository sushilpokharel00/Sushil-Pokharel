import assert from 'node:assert/strict';
import test from 'node:test';
import {
  getAuthScreen,
  getAuthRedirectUrl,
  getDashboardPath,
  getUsernameError,
  isEmailIdentifier,
  isPasswordRecoveryUrl,
  normalizeUsername,
} from './auth-routing.js';

test('username normalization is consistent and case-insensitive', () => {
  assert.equal(normalizeUsername('  Sushil_7  '), 'sushil_7');
});

test('sign-in identifiers distinguish email addresses from usernames', () => {
  assert.equal(isEmailIdentifier('person@example.com'), true);
  assert.equal(isEmailIdentifier('  person@example.com  '), true);
  assert.equal(isEmailIdentifier('sushil_7'), false);
});

test('username validation matches the database constraints', () => {
  assert.equal(getUsernameError('sushil_7'), '');
  assert.notEqual(getUsernameError('ab'), '');
  assert.notEqual(getUsernameError('-starts-with-dash'), '');
  assert.notEqual(getUsernameError('has space'), '');
});

test('only the trusted super-admin role opens the administrator dashboard', () => {
  assert.equal(getDashboardPath('super_admin'), '/admin/dashboard');
  assert.equal(getDashboardPath('admin'), '/user/dashboard');
  assert.equal(getDashboardPath('user'), '/user/dashboard');
  assert.equal(getDashboardPath(undefined), '/user/dashboard');
});

test('sign-in, sign-up, and administrator URLs resolve to the right auth screen', () => {
  assert.equal(getAuthScreen('/account'), 'sign-in');
  assert.equal(getAuthScreen('/login'), 'sign-in');
  assert.equal(getAuthScreen('/signup'), 'sign-up');
  assert.equal(getAuthScreen('/register'), 'sign-up');
  assert.equal(getAuthScreen('/admin/login'), 'admin');
  assert.equal(getAuthScreen('/dashboard'), null);
});

test('auth redirects use only the official production origin', () => {
  assert.equal(
    getAuthRedirectUrl('/reset-password', 'https://sushilpokharel00.com.np'),
    'https://sushilpokharel00.com.np/reset-password',
  );
  assert.throws(() => getAuthRedirectUrl('/reset-password', 'http://example.test'));
  assert.throws(() => getAuthRedirectUrl('/reset-password', 'https://example.com'));
  assert.throws(() => getAuthRedirectUrl('/reset-password', 'https://sushilpokharel00.com.np/path'));
});

test('password recovery links are detected from Better Auth reset tokens', () => {
  assert.equal(isPasswordRecoveryUrl({ hash: '', search: '?token=reset-token' }), true);
  assert.equal(isPasswordRecoveryUrl({ hash: '', search: '?token=reset-token&error=expired' }), false);
  assert.equal(isPasswordRecoveryUrl({ hash: '', search: '?type=signup' }), false);
});
