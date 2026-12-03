import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { hashPassword } from 'better-auth/crypto';
import { createAuth } from './auth.js';
import { sendEmail } from './email.js';
import { handlePublicMcp } from './public-mcp.js';
import {
  constantTimeStringEqual,
  generateAdminOtp,
  hashAdminOtp,
  isRecentMfaSession,
} from './admin-password-reset.js';
import { getPasswordPolicyError } from '../../src/lib/password-policy.js';

const app = new Hono();
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const allowedPagePaths = new Set([
  '/', '/terms', '/privacy', '/privacy-policy', '/disclaimer', '/contact',
  '/support', '/app', '/android', '/android-app', '/user', '/dashboard',
  '/account', '/login', '/newsletter', '/posts', '/beta', '/beta-requested', '/status',
]);
const fileBuckets = new Set(['avatars', 'user-post-images', 'support-attachments']);
const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const databaseUnavailableCodes = new Set([
  '08000', '08001', '08003', '08006', '53300', '57P03',
  'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND',
]);

function jsonError(message, status = 400) {
  throw new HTTPException(status, { message });
}

function now() {
  return new Date().toISOString();
}

function bool(value) {
  return value === true || value === 1;
}

function publicSettings(row) {
  return {
    ...row,
    is_maintenance: bool(row.is_maintenance),
    support_online: bool(row.support_online),
  };
}

function cleanString(value, name, min, max) {
  if (typeof value !== 'string') jsonError(`${name} must be a string.`);
  const result = value.trim();
  if (result.length < min || result.length > max) {
    jsonError(`${name} must be between ${min} and ${max} characters.`);
  }
  return result;
}

async function bodyJson(context) {
  try {
    const body = await context.req.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) jsonError('Invalid request body.');
    return body;
  } catch (error) {
    if (error instanceof HTTPException) throw error;
    jsonError('Request must contain valid JSON.');
  }
}

function authFor(context) {
  return createAuth(context.env, context.req.url);
}

async function sessionFor(context) {
  return authFor(context).api.getSession({ headers: context.req.raw.headers });
}

async function requireUser(context, { allowPasswordReset = false } = {}) {
  const current = await sessionFor(context);
  if (!current?.user) jsonError('Sign in to continue.', 401);
  if (current.user.banned) jsonError('This account is unavailable.', 403);
  if (!allowPasswordReset && current.user.forcePasswordReset) {
    jsonError('Reset your password before continuing.', 428);
  }
  return current;
}

function requireAllowedOrigin(context) {
  const origin = context.req.header('origin');
  const allowedOrigins = [
    context.env.SITE_ORIGIN,
    ...(context.env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean),
  ];
  if (!origin || !allowedOrigins.includes(origin)) {
    jsonError('This request origin is not allowed.', 403);
  }
}

function adminOtpSecret(context) {
  const secret = context.env.ADMIN_SECRET_KEY;
  if (typeof secret !== 'string' || secret.length < 32) {
    jsonError('Administrator recovery is not configured.', 503);
  }
  return secret;
}

async function requireAdmin(context, { requireVerifiedMfa = false } = {}) {
  const current = await requireUser(context);
  if (current.user.role !== 'admin') jsonError('Super Admin access is required.', 403);
  if (!current.user.twoFactorEnabled) {
    jsonError('Enable authenticator MFA before using administrator features.', 403);
  }
  if (requireVerifiedMfa) {
    const factor = await context.env.DB.prepare(
      'SELECT createdAt FROM "twoFactor" WHERE userId = ? AND verified = TRUE',
    ).bind(current.user.id).first();
    if (!isRecentMfaSession(current.session?.createdAt, factor?.createdAt)) {
      jsonError('Complete a fresh authenticator sign-in before generating recovery codes.', 403);
    }
  }
  return current;
}

async function requireMcp(context) {
  const expected = context.env.MCP_API_TOKEN;
  const supplied = context.req.header('authorization')?.replace(/^Bearer\s+/i, '');
  if (!expected || expected.length < 32) jsonError('MCP access is not configured.', 503);
  if (!supplied) jsonError('MCP authorization is required.', 401);
  const [expectedHash, suppliedHash] = await Promise.all([
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(expected)),
    crypto.subtle.digest('SHA-256', new TextEncoder().encode(supplied)),
  ]);
  const left = new Uint8Array(expectedHash);
  const right = new Uint8Array(suppliedHash);
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  if (difference !== 0) jsonError('MCP authorization is invalid.', 403);
}

async function audit(context, actorId, action, resourceType, resourceId = null) {
  await context.env.DB.prepare(
    'INSERT INTO admin_audit_log (actor_id, action, resource_type, resource_id) VALUES (?, ?, ?, ?)',
  ).bind(actorId, action, resourceType, resourceId).run();
}

async function activity(context, userId, event) {
  await context.env.DB.prepare(
    'INSERT INTO user_activity (user_id, event) VALUES (?, ?)',
  ).bind(userId, event).run();
}

function fileKey(bucket, path) {
  return `${bucket}/${path}`;
}

function fileUrl(context, bucket, path) {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return new URL(`/api/files/${bucket}/${encoded}`, context.req.url).toString();
}

function base64Url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function hashValue(value) {
  return base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
}

async function signToken(payload, secret) {
  if (!secret || secret.length < 32) throw new Error('Newsletter token signing is not configured.');
  const encoded = base64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(encoded));
  return `${encoded}.${base64Url(new Uint8Array(signature))}`;
}

async function verifyToken(token, secret) {
  if (!secret || secret.length < 32) throw new Error('Newsletter token signing is not configured.');
  const [encoded, signature, extra] = token.split('.');
  if (!encoded || !signature || extra) return null;
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const normalized = signature.replace(/-/g, '+').replace(/_/g, '/');
  const signatureBytes = Uint8Array.from(
    atob(normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=')),
    (character) => character.charCodeAt(0),
  );
  if (!await crypto.subtle.verify('HMAC', key, signatureBytes, new TextEncoder().encode(encoded))) return null;
  const normalizedPayload = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(
    atob(normalizedPayload.padEnd(Math.ceil(normalizedPayload.length / 4) * 4, '=')),
    (character) => character.charCodeAt(0),
  )));
  if (typeof payload.exp !== 'number' || payload.exp < Date.now()) return null;
  return payload;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

app.use('*', cors({
  origin: (origin, context) => {
    const allowed = [
      context.env.SITE_ORIGIN,
      ...(context.env.ALLOWED_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean),
    ];
    return !origin || allowed.includes(origin) ? origin : '';
  },
  credentials: true,
  allowHeaders: ['content-type', 'authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  maxAge: 86400,
}));

app.use('/api/*', async (context, next) => {
  const isReadOnlyMethod = ['GET', 'HEAD', 'OPTIONS'].includes(context.req.method);
  const isAuthRoute = context.req.path.startsWith('/api/auth/');
  if (context.env.MIGRATION_FREEZE === 'true' && (!isReadOnlyMethod || isAuthRoute)) {
    return context.json({ error: 'The service is temporarily read-only for a planned migration.' }, 503);
  }
  await next();
});

app.post('/api/auth/request-password-reset', (context) => context.json({
  error: 'Email password resets are disabled. Contact an administrator for a one-time recovery code.',
}, 410));
app.on(['GET', 'POST'], '/api/auth/*', (context) => authFor(context).handler(context.req.raw));
app.all('/api/mcp/public', async (context) => handlePublicMcp(context.req.raw, context.env));

app.post('/api/admin/password-reset/otp', async (context) => {
  requireAllowedOrigin(context);
  const current = await requireAdmin(context, { requireVerifiedMfa: true });
  const input = await bodyJson(context);
  const email = cleanString(input.email, 'Email', 3, 254).toLowerCase();
  if (!emailPattern.test(email)) jsonError('Enter a valid email address.');
  if (input.confirmedOwnership !== true) {
    jsonError('Confirm that you independently verified this account owner before issuing a code.');
  }

  const target = await context.env.DB.prepare(
    `SELECT id, email FROM "user"
     WHERE lower(email) = ? AND EXISTS (
       SELECT 1 FROM account
       WHERE account.userId = "user".id AND account.providerId = 'credential'
     )`,
  ).bind(email).first();
  if (!target) jsonError('No account was found for that email address.', 404);

  const otp = generateAdminOtp();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
  const otpHash = await hashAdminOtp(target.id, otp, adminOtpSecret(context));
  const createdAt = now();
  await context.env.DB.batch([
    context.env.DB.prepare(
      `INSERT INTO admin_password_reset_otps
         (user_id, otp_hash, expires_at, attempts, attempt_nonce, ownership_confirmed_by, created_at)
       VALUES (?, ?, ?, 0, NULL, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         otp_hash = excluded.otp_hash,
         expires_at = excluded.expires_at,
         attempts = 0,
         attempt_nonce = NULL,
         ownership_confirmed_by = excluded.ownership_confirmed_by,
         created_at = excluded.created_at`,
    ).bind(target.id, otpHash, expiresAt, current.user.id, createdAt),
    context.env.DB.prepare(
      `INSERT INTO admin_audit_log (actor_id, action, resource_type, resource_id)
       VALUES (?, 'password_reset_otp_generated', 'user', ?)`,
    ).bind(current.user.id, target.id),
  ]);
  return context.json({ email: target.email, otp, expiresAt });
});

app.post('/api/account/admin-password-reset', async (context) => {
  requireAllowedOrigin(context);
  const input = await bodyJson(context);
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const otp = typeof input.otp === 'string' ? input.otp.trim() : '';
  const newPassword = input.newPassword;
  const invalidRecovery = () => jsonError('The recovery details are invalid, expired, or already used.', 400);

  if (!emailPattern.test(email) || !/^\d{6}$/.test(otp)) invalidRecovery();
  if (typeof newPassword !== 'string' || newPassword.length > 128) {
    jsonError('Password must be 128 characters or fewer.');
  }
  const passwordError = getPasswordPolicyError(newPassword);
  if (passwordError) jsonError(passwordError);

  const target = await context.env.DB.prepare(
    'SELECT id FROM "user" WHERE lower(email) = ?',
  ).bind(email).first();
  if (!target) invalidRecovery();

  const currentTime = now();
  const activeReset = await context.env.DB.prepare(
    `SELECT otp_hash FROM admin_password_reset_otps
     WHERE user_id = ? AND expires_at > ? AND attempts < 5
       AND ownership_confirmed_by IS NOT NULL`,
  ).bind(target.id, currentTime).first();
  if (!activeReset) invalidRecovery();

  const otpHash = await hashAdminOtp(target.id, otp, adminOtpSecret(context));
  if (!constantTimeStringEqual(activeReset.otp_hash, otpHash)) {
    await context.env.DB.prepare(
      `UPDATE admin_password_reset_otps SET attempts = attempts + 1
       WHERE user_id = ? AND otp_hash = ? AND expires_at > ? AND attempts < 5`,
    ).bind(target.id, activeReset.otp_hash, currentTime).run();
    invalidRecovery();
  }

  const passwordHash = await hashPassword(newPassword);
  const attemptNonce = crypto.randomUUID();
  const updatedAt = now();
  const results = await context.env.DB.batch([
    context.env.DB.prepare(
      `UPDATE admin_password_reset_otps
       SET attempts = attempts + 1, attempt_nonce = ?
       WHERE user_id = ? AND otp_hash = ? AND expires_at > ? AND attempts < 5
         AND ownership_confirmed_by IS NOT NULL`,
    ).bind(attemptNonce, target.id, activeReset.otp_hash, currentTime),
    context.env.DB.prepare(
      `UPDATE account SET password = ?, updatedAt = ?
       WHERE userId = ? AND providerId = 'credential'
         AND EXISTS (
           SELECT 1 FROM admin_password_reset_otps
           WHERE user_id = ? AND otp_hash = ? AND expires_at > ?
             AND attempts <= 5 AND attempt_nonce = ?
             AND ownership_confirmed_by IS NOT NULL
         )`,
    ).bind(passwordHash, updatedAt, target.id, target.id, activeReset.otp_hash, currentTime, attemptNonce),
    context.env.DB.prepare(
      `UPDATE "user" SET emailVerified = TRUE, forcePasswordReset = FALSE, updatedAt = ?
       WHERE id = ? AND EXISTS (
         SELECT 1 FROM account
         WHERE userId = ? AND providerId = 'credential'
           AND password = ?
       )`,
    ).bind(updatedAt, target.id, target.id, passwordHash),
    context.env.DB.prepare(
      `DELETE FROM session WHERE userId = ? AND EXISTS (
         SELECT 1 FROM account
         WHERE userId = ? AND providerId = 'credential'
           AND password = ?
       )`,
    ).bind(target.id, target.id, passwordHash),
    context.env.DB.prepare(
      `INSERT INTO admin_audit_log (actor_id, action, resource_type, resource_id)
       SELECT ownership_confirmed_by, 'admin_password_reset_completed', 'user', ?
       FROM admin_password_reset_otps
       WHERE user_id = ? AND otp_hash = ? AND EXISTS (
         SELECT 1 FROM account
         WHERE userId = ? AND providerId = 'credential'
           AND password = ?
       )`,
    ).bind(target.id, target.id, activeReset.otp_hash, target.id, passwordHash),
    context.env.DB.prepare(
      `DELETE FROM admin_password_reset_otps
       WHERE user_id = ? AND otp_hash = ? AND EXISTS (
         SELECT 1 FROM account
         WHERE userId = ? AND providerId = 'credential'
           AND password = ?
       ) AND EXISTS (
         SELECT 1 FROM "user" WHERE id = ? AND emailVerified = TRUE
       )`,
    ).bind(target.id, activeReset.otp_hash, target.id, passwordHash, target.id),
  ]);

  if (!results[1]?.meta?.changes) invalidRecovery();
  if (!results[2]?.meta?.changes || !results[4]?.meta?.changes || !results[5]?.meta?.changes) {
    throw new Error('Admin-assisted password reset did not complete all required updates.');
  }
  return context.json({
    ok: true,
    message: 'Your password was reset and an administrator confirmed your account ownership. Sign in with your new password.',
  });
});

app.get('/api/settings', async (context) => {
  const settings = await context.env.DB.prepare(
    'SELECT site_status, is_maintenance, maintenance_title, maintenance_message, support_online, site_name, site_description, updated_at FROM site_settings WHERE id = 1',
  ).first();
  if (!settings) jsonError('Website settings are not initialized.', 503);
  return context.json(publicSettings(settings));
});

app.patch('/api/profile/avatar', async (context) => {
  const current = await requireUser(context);
  const { avatar_path: path } = await bodyJson(context);
  if (typeof path !== 'string' || !path.startsWith(`${current.user.id}/`)) {
    jsonError('Avatar files must belong to your account.');
  }
  await context.env.DB.prepare(
    'UPDATE profiles SET avatar_path = ?, updated_at = ? WHERE user_id = ?',
  ).bind(path, now(), current.user.id).run();
  return context.json({ ok: true });
});

app.get('/api/posts', async (context) => {
  const { results } = await context.env.DB.prepare(
    `SELECT id, title, content, category, featured_image_path, status, featured, created_at, updated_at
     FROM user_posts WHERE status = 'approved'
     ORDER BY featured DESC, updated_at DESC LIMIT 100`,
  ).all();
  return context.json(results.map((post) => ({
    ...post,
    featured: bool(post.featured),
    featured_image_url: post.featured_image_path
      ? fileUrl(context, 'user-post-images', post.featured_image_path)
      : '',
  })));
});

app.get('/api/status', async (context) => {
  const settings = await context.env.DB.prepare(
    'SELECT is_maintenance, maintenance_title, maintenance_message, updated_at FROM site_settings WHERE id = 1',
  ).first();
  if (!settings) jsonError('Website settings are not initialized.', 503);
  const today = new Date().toISOString().slice(0, 10);
  const weekStart = new Date(Date.now() - 6 * 86400000).toISOString().slice(0, 10);
  const [todayCount, weekCount] = await Promise.all([
    context.env.DB.prepare('SELECT COUNT(*) AS count FROM page_views WHERE viewed_on = ?').bind(today).first(),
    context.env.DB.prepare('SELECT COUNT(*) AS count FROM page_views WHERE viewed_on >= ?').bind(weekStart).first(),
  ]);
  return context.json({
    settings: { ...settings, is_maintenance: bool(settings.is_maintenance) },
    traffic: { trafficToday: todayCount.count, trafficLast7Days: weekCount.count },
    checkedAt: now(),
  });
});

app.post('/api/page-view', async (context) => {
  if (!context.env.ANALYTICS_HASH_SECRET || context.env.ANALYTICS_HASH_SECRET.length < 32) {
    jsonError('Analytics is not configured.', 503);
  }
  const { pagePath } = await bodyJson(context);
  if (typeof pagePath !== 'string' || !allowedPagePaths.has(pagePath)
    || !/^\/[A-Za-z0-9._~/-]*$/.test(pagePath)
    || pagePath.split('/').some((part) => part === '.' || part === '..')) {
    jsonError('Invalid page path.');
  }
  const address = context.req.header('cf-connecting-ip')
    ?? context.req.header('x-forwarded-for')?.split(',')[0]?.trim();
  if (!address) jsonError('Visitor network information is unavailable.', 400);
  const day = new Date().toISOString().slice(0, 10);
  const visitorHash = await hashValue(`${context.env.ANALYTICS_HASH_SECRET}:${day}:${address}`);
  await context.env.DB.prepare(
    'INSERT OR IGNORE INTO page_views (visitor_hash, page_path, viewed_on) VALUES (?, ?, ?)',
  ).bind(visitorHash, pagePath, day).run();
  return context.json({ ok: true });
});

app.get('/api/dashboard', async (context) => {
  const current = await requireUser(context);
  const userId = current.user.id;
  const username = current.user.username || `member_${userId.replace(/-/g, '').slice(0, 25)}`;
  await context.env.DB.prepare(
    `INSERT OR IGNORE INTO profiles (user_id, username, full_name)
     VALUES (?, ?, ?)`,
  ).bind(userId, username, current.user.name ?? '').run();
  const [profile, posts, announcements, activityRows, supportCount, subscriber] = await Promise.all([
    context.env.DB.prepare(
      'SELECT username, full_name, avatar_path, phone_number, emergency_contact, address, email_notifications, newsletter_enabled FROM profiles WHERE user_id = ?',
    ).bind(userId).first(),
    context.env.DB.prepare(
      `SELECT id, title, content, category, featured_image_path, status, moderation_note, featured, created_at, updated_at
       FROM user_posts WHERE user_id = ? ORDER BY updated_at DESC LIMIT 100`,
    ).bind(userId).all(),
    context.env.DB.prepare(
      'SELECT id, title, body, published_at FROM announcements WHERE published = 1 ORDER BY published_at DESC LIMIT 20',
    ).all(),
    context.env.DB.prepare(
      'SELECT id, event, created_at FROM user_activity WHERE user_id = ? ORDER BY created_at DESC LIMIT 20',
    ).bind(userId).all(),
    context.env.DB.prepare(
      "SELECT COUNT(*) AS count FROM support_requests WHERE user_id = ? AND status <> 'resolved'",
    ).bind(userId).first(),
    context.env.DB.prepare(
      "SELECT id FROM subscribers WHERE user_id = ? AND status = 'subscribed' LIMIT 1",
    ).bind(userId).first(),
  ]);
  return context.json({
    user: {
      id: userId,
      name: current.user.name,
      email: current.user.email,
      username,
      role: current.user.role,
      forcePasswordReset: Boolean(current.user.forcePasswordReset),
    },
    profile: profile && {
      ...profile,
      email_notifications: bool(profile.email_notifications),
      newsletter_enabled: bool(profile.newsletter_enabled),
      avatar_url: profile.avatar_path ? fileUrl(context, 'avatars', profile.avatar_path) : '',
    },
    posts: posts.results.map((post) => ({
      ...post,
      featured: bool(post.featured),
      featured_image_url: post.featured_image_path
        ? fileUrl(context, 'user-post-images', post.featured_image_path)
        : '',
    })),
    announcements: announcements.results,
    activity: activityRows.results,
    supportRequestCount: supportCount.count,
    subscribed: Boolean(subscriber),
  });
});

app.put('/api/profile', async (context) => {
  const current = await requireUser(context);
  const input = await bodyJson(context);
  const username = cleanString(input.username, 'Username', 3, 32).toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(username)) jsonError('Enter a valid username.');
  const fullName = cleanString(input.full_name ?? '', 'Name', 0, 100);
  const avatarPath = input.avatar_path ?? null;
  if (avatarPath && (typeof avatarPath !== 'string' || !avatarPath.startsWith(`${current.user.id}/`))) {
    jsonError('Avatar files must belong to your account.');
  }
  const phone = cleanString(input.phone_number ?? '', 'Phone number', 0, 40);
  const emergencyContact = cleanString(input.emergency_contact ?? '', 'Emergency contact', 0, 160);
  const address = cleanString(input.address ?? '', 'Address', 0, 500);
  if (typeof input.email_notifications !== 'boolean') jsonError('Choose whether to receive account email notifications.');
  try {
    await context.env.DB.prepare(
      `INSERT INTO profiles (user_id, username, full_name, avatar_path, phone_number, emergency_contact, address, email_notifications, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET username = excluded.username, full_name = excluded.full_name,
         phone_number = excluded.phone_number, emergency_contact = excluded.emergency_contact,
         avatar_path = excluded.avatar_path, address = excluded.address,
         email_notifications = excluded.email_notifications, updated_at = excluded.updated_at`,
    ).bind(current.user.id, username, fullName, avatarPath, phone, emergencyContact, address,
      Number(input.email_notifications), now()).run();
    await context.env.DB.prepare('UPDATE "user" SET username = ?, name = ?, updatedAt = ? WHERE id = ?')
      .bind(username, fullName || current.user.name, now(), current.user.id).run();
  } catch (error) {
    if (String(error).includes('UNIQUE constraint failed')) jsonError('That username is already in use.', 409);
    throw error;
  }
  await activity(context, current.user.id, 'profile_updated');
  return context.json({ ok: true });
});

app.post('/api/posts', async (context) => {
  const current = await requireUser(context);
  const input = await bodyJson(context);
  const title = cleanString(input.title, 'Title', 3, 160);
  const content = cleanString(input.content, 'Content', 20, 20000);
  const category = input.category ?? 'other';
  if (!['announcement', 'story', 'question', 'project', 'other'].includes(category)) jsonError('Choose a valid post category.');
  const imagePath = input.featured_image_path || null;
  if (imagePath && (typeof imagePath !== 'string' || !imagePath.startsWith(`${current.user.id}/`))) {
    jsonError('Post images must belong to your account.');
  }
  const id = crypto.randomUUID();
  const submit = input.submit === true;
  await context.env.DB.prepare(
    `INSERT INTO user_posts (id, user_id, title, content, category, featured_image_path, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, current.user.id, title, content, category, imagePath, submit ? 'pending' : 'draft').run();
  await activity(context, current.user.id, submit ? 'post_submitted' : 'post_created');
  return context.json({ id, status: submit ? 'pending' : 'draft' }, 201);
});

app.patch('/api/posts/:id', async (context) => {
  const current = await requireUser(context);
  const input = await bodyJson(context);
  const post = await context.env.DB.prepare(
    'SELECT status, featured_image_path FROM user_posts WHERE id = ? AND user_id = ?',
  ).bind(context.req.param('id'), current.user.id).first();
  if (!post) jsonError('Post not found.', 404);
  if (!['draft', 'pending', 'rejected', 'approved'].includes(post.status)) jsonError('This post cannot be edited.', 409);
  const title = cleanString(input.title, 'Title', 3, 160);
  const content = cleanString(input.content, 'Content', 20, 20000);
  const category = input.category ?? 'other';
  if (!['announcement', 'story', 'question', 'project', 'other'].includes(category)) jsonError('Choose a valid post category.');
  const imagePath = input.featured_image_path ?? post.featured_image_path;
  if (imagePath && (typeof imagePath !== 'string' || !imagePath.startsWith(`${current.user.id}/`))) {
    jsonError('Post images must belong to your account.');
  }
  const submit = input.submit === true;
  const status = submit ? 'pending' : post.status === 'approved' ? 'draft' : post.status;
  await context.env.DB.prepare(
    `UPDATE user_posts SET title = ?, content = ?, category = ?, featured_image_path = ?,
       status = ?, featured = 0, moderation_note = NULL, reviewed_at = NULL, updated_at = ?
     WHERE id = ? AND user_id = ?`,
  ).bind(title, content, category, imagePath, status, now(), context.req.param('id'), current.user.id).run();
  await activity(context, current.user.id, submit ? 'post_submitted' : 'post_updated');
  return context.json({ ok: true, status });
});

app.delete('/api/posts/:id', async (context) => {
  const current = await requireUser(context);
  const id = context.req.param('id');
  const post = await context.env.DB.prepare(
    'SELECT featured_image_path FROM user_posts WHERE id = ? AND user_id = ?',
  ).bind(id, current.user.id).first();
  if (!post) jsonError('Post not found.', 404);
  await context.env.DB.prepare('DELETE FROM user_posts WHERE id = ? AND user_id = ?')
    .bind(id, current.user.id).run();
  await activity(context, current.user.id, 'post_deleted');
  if (post.featured_image_path) await context.env.FILES.delete(fileKey('user-post-images', post.featured_image_path));
  return context.json({ ok: true });
});

app.get('/api/support', async (context) => {
  const current = await requireUser(context);
  const [requests, settings] = await Promise.all([
    context.env.DB.prepare(
      `SELECT id, subject, message, admin_reply, created_at, replied_at, category, priority, status, attachment_path
       FROM support_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 50`,
    ).bind(current.user.id).all(),
    context.env.DB.prepare('SELECT support_online FROM site_settings WHERE id = 1').first(),
  ]);
  return context.json({
    requests: requests.results.map((request) => ({
      ...request,
      attachment_url: request.attachment_path ? fileUrl(context, 'support-attachments', request.attachment_path) : '',
    })),
    supportOnline: bool(settings?.support_online),
  });
});

app.post('/api/support', async (context) => {
  const current = await requireUser(context);
  const input = await bodyJson(context);
  const subject = cleanString(input.subject, 'Subject', 3, 120);
  const message = cleanString(input.message, 'Message', 20, 3000);
  const category = input.category ?? 'other';
  const priority = input.priority ?? 'normal';
  if (!['account', 'technical', 'content', 'other'].includes(category)) jsonError('Choose a valid support category.');
  if (!['low', 'normal', 'high'].includes(priority)) jsonError('Choose a valid priority.');
  const attachmentPath = input.attachment_path || null;
  if (attachmentPath && (typeof attachmentPath !== 'string' || !attachmentPath.startsWith(`${current.user.id}/`))) {
    jsonError('Support attachments must belong to your account.');
  }
  const id = crypto.randomUUID();
  await context.env.DB.prepare(
    `INSERT INTO support_requests (id, user_id, requester_email, subject, message, category, priority, attachment_path)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).bind(id, current.user.id, current.user.email, subject, message, category, priority, attachmentPath).run();
  return context.json({ id }, 201);
});

app.post('/api/files/:bucket', async (context) => {
  const current = await requireUser(context);
  const bucket = context.req.param('bucket');
  if (!fileBuckets.has(bucket)) jsonError('Invalid file collection.');
  const form = await context.req.formData();
  const file = form.get('file');
  const path = form.get('path');
  if (!(file instanceof File) || typeof path !== 'string' || !path.startsWith(`${current.user.id}/`)) {
    jsonError('Choose a valid file path and upload.');
  }
  const maxBytes = bucket === 'avatars' ? 2 * 1024 * 1024 : 5 * 1024 * 1024;
  if (!imageTypes.has(file.type) || file.size === 0 || file.size > maxBytes) {
    jsonError('Use a JPG, PNG, or WebP image within the allowed file size.');
  }
  await context.env.FILES.put(fileKey(bucket, path), file.stream(), {
    httpMetadata: { contentType: file.type },
  });
  return context.json({ path }, 201);
});

app.delete('/api/files/:bucket', async (context) => {
  const current = await requireUser(context);
  const bucket = context.req.param('bucket');
  const { path } = await bodyJson(context);
  if (!fileBuckets.has(bucket) || typeof path !== 'string' || !path.startsWith(`${current.user.id}/`)) {
    jsonError('Invalid file path.');
  }
  await context.env.FILES.delete(fileKey(bucket, path));
  return context.json({ ok: true });
});

app.get('/api/files/:bucket/*', async (context) => {
  const bucket = context.req.param('bucket');
  const path = context.req.param('*');
  if (!fileBuckets.has(bucket) || !path || path.split('/').some((part) => part === '.' || part === '..')) {
    jsonError('File not found.', 404);
  }
  const key = fileKey(bucket, path);
  const object = await context.env.FILES.get(key);
  if (!object) jsonError('File not found.', 404);
  if (bucket !== 'avatars') {
    const current = await requireUser(context);
    const owner = path.split('/')[0] === current.user.id;
    const admin = current.user.role === 'admin' && current.user.twoFactorEnabled;
    if (!owner && !admin) jsonError('You cannot access this file.', 403);
    if (bucket === 'support-attachments' && admin && !owner) {
      const request = await context.env.DB.prepare(
        'SELECT id FROM support_requests WHERE attachment_path = ? LIMIT 1',
      ).bind(path).first();
      if (!request) jsonError('File not found.', 404);
    }
  }
  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set('etag', object.httpEtag);
  headers.set('cache-control', bucket === 'avatars' ? 'public, max-age=3600' : 'private, no-store');
  return new Response(object.body, { headers });
});

app.post('/api/newsletter', async (context) => {
  const input = await bodyJson(context);
  if (input.action === 'subscribe' || input.action === 'manage') {
    let email;
    let userId = null;
    if (input.action === 'manage') {
      const current = await requireUser(context);
      if (typeof input.enabled !== 'boolean') jsonError('enabled must be a boolean.');
      email = current.user.email.toLowerCase();
      userId = current.user.id;
      if (!input.enabled) {
        await context.env.DB.batch([
          context.env.DB.prepare(
            "UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE user_id = ?",
          ).bind(now(), now(), userId),
          context.env.DB.prepare(
            'UPDATE profiles SET newsletter_enabled = 0 WHERE user_id = ?',
          ).bind(userId),
        ]);
        return context.json({ ok: true, subscribed: false });
      }
    } else {
      if (input.consent !== true || typeof input.email !== 'string') jsonError('Confirm your subscription and enter a valid email address.');
      email = input.email.trim().toLowerCase();
      if (typeof input.company === 'string' && input.company.trim()) {
        return context.json({ ok: true, message: 'If this address can be subscribed, a confirmation email will be sent.' });
      }
    }
    if (!emailPattern.test(email) || email.length > 254) jsonError('Enter a valid email address.');
    const existing = await context.env.DB.prepare(
      'SELECT id, status, user_id, updated_at FROM subscribers WHERE email = ?',
    ).bind(email).first();
    if (existing?.status === 'subscribed') {
      if (userId) {
        await context.env.DB.batch([
          context.env.DB.prepare(
            'UPDATE subscribers SET user_id = COALESCE(user_id, ?), updated_at = ? WHERE id = ?',
          ).bind(userId, now(), existing.id),
          context.env.DB.prepare(
            'UPDATE profiles SET newsletter_enabled = 1 WHERE user_id = ?',
          ).bind(userId),
        ]);
      }
      return context.json({ ok: true, message: 'If this address can be subscribed, a confirmation email will be sent.' });
    }
    if (existing?.status === 'pending' && Date.now() - Date.parse(existing.updated_at) < 60_000) {
      return context.json({ ok: true, message: 'If this address can be subscribed, a confirmation email will be sent.' });
    }
    const id = existing?.id ?? crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 86400000).toISOString();
    const token = await signToken({ id, email, kind: 'confirm', exp: Date.now() + 86400000 }, context.env.NEWSLETTER_TOKEN_SECRET);
    await context.env.DB.prepare(
      `INSERT INTO subscribers (id, user_id, email, status, confirmation_token_hash, token_expires_at, confirmed_at, unsubscribed_at, updated_at)
       VALUES (?, ?, ?, 'pending', ?, ?, NULL, NULL, ?)
       ON CONFLICT(email) DO UPDATE SET user_id = COALESCE(excluded.user_id, subscribers.user_id),
         status = 'pending', confirmation_token_hash = excluded.confirmation_token_hash,
         token_expires_at = excluded.token_expires_at, confirmed_at = NULL,
         unsubscribed_at = NULL, updated_at = excluded.updated_at`,
    ).bind(id, userId, email, await hashValue(token), expiresAt, now()).run();
    const confirmUrl = `${context.env.SITE_ORIGIN}/newsletter?token=${encodeURIComponent(token)}&action=confirm`;
    await sendEmail(context.env, {
      to: email,
      subject: 'Confirm your newsletter subscription',
      body: 'Choose the button below to confirm that you want to receive occasional website and platform updates.',
      actionUrl: confirmUrl,
      actionLabel: 'Confirm subscription',
    });
    return context.json({ ok: true, message: 'Check your email for a confirmation link.' });
  }
  if (input.action === 'confirm' || input.action === 'unsubscribe') {
    if (typeof input.token !== 'string') jsonError('This link is invalid or expired.');
    const token = await verifyToken(input.token, context.env.NEWSLETTER_TOKEN_SECRET);
    const kind = input.action === 'confirm' ? 'confirm' : 'unsubscribe';
    if (!token || token.kind !== kind || typeof token.email !== 'string' || !emailPattern.test(token.email)) {
      jsonError('This link is invalid or expired.');
    }
    const subscriber = await context.env.DB.prepare(
      'SELECT id, user_id, status, confirmation_token_hash, token_expires_at FROM subscribers WHERE id = ? AND email = ?',
    ).bind(token.id, token.email).first();
    if (!subscriber) jsonError('This link is invalid or expired.');
    if (input.action === 'confirm') {
      if (subscriber.status !== 'pending'
        || subscriber.confirmation_token_hash !== await hashValue(input.token)
        || !subscriber.token_expires_at
        || Date.parse(subscriber.token_expires_at) < Date.now()) {
        jsonError('This link is invalid or expired.');
      }
      await context.env.DB.batch([
        context.env.DB.prepare(
          "UPDATE subscribers SET status = 'subscribed', confirmed_at = ?, confirmation_token_hash = NULL, token_expires_at = NULL, updated_at = ? WHERE id = ?",
        ).bind(now(), now(), subscriber.id),
        ...(subscriber.user_id ? [context.env.DB.prepare(
          'UPDATE profiles SET newsletter_enabled = 1 WHERE user_id = ?',
        ).bind(subscriber.user_id)] : []),
      ]);
      return context.json({ ok: true, subscribed: true });
    }
    await context.env.DB.batch([
      context.env.DB.prepare(
        "UPDATE subscribers SET status = 'unsubscribed', unsubscribed_at = ?, updated_at = ? WHERE id = ?",
      ).bind(now(), now(), subscriber.id),
      ...(subscriber.user_id ? [context.env.DB.prepare(
        'UPDATE profiles SET newsletter_enabled = 0 WHERE user_id = ?',
      ).bind(subscriber.user_id)] : []),
    ]);
    return context.json({ ok: true, subscribed: false });
  }
  jsonError('Unsupported newsletter action.');
});

async function adminGet(context) {
  const current = await requireAdmin(context);
  const action = context.req.query('action');
  if (action === 'dashboard') {
    const since = new Date(Date.now() - 29 * 86400000).toISOString().slice(0, 10);
    const [users, sessions, pending, approved, subscribers, views, daily] = await Promise.all([
      context.env.DB.prepare('SELECT COUNT(*) AS count FROM "user"').first(),
      context.env.DB.prepare('SELECT COUNT(DISTINCT userId) AS count FROM session WHERE createdAt >= ?').bind(new Date(Date.now() - 900000).toISOString()).first(),
      context.env.DB.prepare("SELECT COUNT(*) AS count FROM user_posts WHERE status = 'pending'").first(),
      context.env.DB.prepare("SELECT COUNT(*) AS count FROM user_posts WHERE status = 'approved'").first(),
      context.env.DB.prepare("SELECT COUNT(*) AS count FROM subscribers WHERE status = 'subscribed'").first(),
      context.env.DB.prepare('SELECT COUNT(*) AS count FROM page_views WHERE viewed_on >= ?').bind(since).first(),
      context.env.DB.prepare('SELECT visitor_hash, viewed_on FROM page_views WHERE viewed_on >= ? LIMIT 10000').bind(since).all(),
    ]);
    const grouped = new Map();
    for (const row of daily.results) {
      if (!grouped.has(row.viewed_on)) grouped.set(row.viewed_on, new Set());
      grouped.get(row.viewed_on).add(row.visitor_hash);
    }
    return context.json({ metrics: {
      totalUsers: users.count,
      activeSessionsEstimate: sessions.count,
      pendingPosts: pending.count,
      approvedPosts: approved.count,
      newsletterSubscribers: subscribers.count,
      uniquePageViewsLast30Days: views.count,
      dailyTraffic: Array.from(grouped, ([date, visitors]) => ({ date, uniqueVisitors: visitors.size }))
        .sort((left, right) => left.date.localeCompare(right.date)),
      activeSessionsNote: 'Estimate based on sessions created in the last 15 minutes; not a live session count.',
      uptimeNote: 'No uptime-monitoring provider is configured.',
    } });
  }
  if (action === 'users') {
    const page = Math.max(1, Math.min(50, Number.parseInt(context.req.query('page') ?? '1', 10) || 1));
    const users = await context.env.DB.prepare(
      `SELECT id, email, role, emailVerified, twoFactorEnabled, banned, banExpires, createdAt
       FROM "user" ORDER BY createdAt DESC LIMIT 100 OFFSET ?`,
    ).bind((page - 1) * 100).all();
    return context.json({
      users: users.results.map((user) => ({
        id: user.id,
        email: user.email,
        role: user.role === 'admin' ? 'super_admin' : 'user',
        confirmed: bool(user.emailVerified),
        mfaEnabled: bool(user.twoFactorEnabled),
        banned: bool(user.banned) && (!user.banExpires || Date.parse(user.banExpires) > Date.now()),
        createdAt: user.createdAt,
        lastSignInAt: null,
      })),
      page,
      hasMore: users.results.length === 100,
    });
  }
  if (action === 'audit-log') {
    const events = await context.env.DB.prepare(
      'SELECT id, actor_id, action, resource_type, resource_id, created_at FROM admin_audit_log ORDER BY created_at DESC LIMIT 100',
    ).all();
    return context.json({ events: events.results });
  }
  if (action === 'newsletter-campaigns') {
    const campaigns = await context.env.DB.prepare(
      'SELECT id, subject, body, status, recipient_count, sent_at, created_at FROM newsletter_campaigns ORDER BY created_at DESC LIMIT 50',
    ).all();
    return context.json({ campaigns: campaigns.results });
  }
  if (action === 'pending-posts') {
    const posts = await context.env.DB.prepare(
      `SELECT id, user_id, title, content, category, featured_image_path, status, moderation_note, featured, created_at
       FROM user_posts WHERE status = 'pending' ORDER BY created_at ASC LIMIT 100`,
    ).all();
    return context.json({ posts: posts.results.map((post) => ({
      ...post,
      featured: bool(post.featured),
      featured_image_url: post.featured_image_path
        ? fileUrl(context, 'user-post-images', post.featured_image_path)
        : '',
    })) });
  }
  if (action === 'announcements') {
    const rows = await context.env.DB.prepare(
      'SELECT id, title, body, published, published_at, created_at FROM announcements ORDER BY created_at DESC LIMIT 50',
    ).all();
    return context.json({ announcements: rows.results.map((row) => ({ ...row, published: bool(row.published) })) });
  }
  jsonError('Unsupported administrator action.');
}

async function sendNewsletter(context, actorId, subject, body, campaignId) {
  const apiKey = context.env.RESEND_API_KEY;
  const from = context.env.NEWSLETTER_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Newsletter delivery is not configured.');
  const rows = await context.env.DB.prepare(
    "SELECT id, email FROM subscribers WHERE status = 'subscribed' ORDER BY created_at ASC LIMIT 5000",
  ).all();
  if (!rows.results.length) return { sent: 0 };
  const id = campaignId || crypto.randomUUID();
  const campaign = await context.env.DB.prepare(
    `INSERT INTO newsletter_campaigns (id, subject, body, status, recipient_count, sent_by)
     VALUES (?, ?, ?, 'sending', 0, ?)
     ON CONFLICT(id) DO UPDATE SET subject = excluded.subject, body = excluded.body,
       status = 'sending', recipient_count = 0, sent_by = excluded.sent_by
     WHERE newsletter_campaigns.status = 'draft'`,
  ).bind(id, subject, body, actorId).run();
  if (campaign.meta.changes === 0) jsonError('Choose a valid newsletter draft.', 409);
  let sent = 0;
  try {
    for (let start = 0; start < rows.results.length; start += 100) {
      const batch = await Promise.all(rows.results.slice(start, start + 100).map(async (subscriber) => {
        const token = await signToken({
          id: subscriber.id,
          email: subscriber.email,
          kind: 'unsubscribe',
          exp: Date.now() + 10 * 365 * 86400000,
        }, context.env.NEWSLETTER_TOKEN_SECRET);
        const unsubscribeUrl = `${context.env.SITE_ORIGIN}/newsletter?token=${encodeURIComponent(token)}&action=unsubscribe`;
        const escaped = body.split(/\r?\n/).map((line) => escapeHtml(line) || '&nbsp;').join('<br>');
        return {
          from,
          to: [subscriber.email],
          subject,
          html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#24312b"><main style="max-width:600px;margin:32px auto;padding:32px;border:1px solid #e3e9e5;border-radius:12px"><p style="color:#527362;font-weight:bold">SUSHIL POKHAREL</p><h1>${escapeHtml(subject)}</h1><p style="line-height:1.75">${escaped}</p><p style="font-size:12px;color:#78837d">You received this update because you subscribed to emails from ${context.env.SITE_ORIGIN}. <a href="${unsubscribeUrl}">Unsubscribe</a>.</p></main></body></html>`,
        };
      }));
      const response = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(batch),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) throw new Error(`Email provider rejected a newsletter batch (HTTP ${response.status}).`);
      sent += batch.length;
    }
    await context.env.DB.prepare(
      "UPDATE newsletter_campaigns SET status = 'sent', recipient_count = ?, sent_at = ? WHERE id = ?",
    ).bind(sent, now(), id).run();
    return { sent, campaignId: id };
  } catch (error) {
    await context.env.DB.prepare(
      "UPDATE newsletter_campaigns SET status = 'failed', recipient_count = ? WHERE id = ?",
    ).bind(sent, id).run();
    throw error;
  }
}

app.get('/api/admin', adminGet);

app.put('/api/admin/settings', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  if (!['live', 'maintenance', 'offline'].includes(input.site_status)) jsonError('Choose a valid site status.');
  const title = cleanString(input.maintenance_title, 'Heading', 1, 120);
  const message = cleanString(input.maintenance_message, 'Message', 1, 500);
  const siteName = cleanString(input.site_name, 'Site name', 1, 100);
  const description = cleanString(input.site_description, 'Description', 1, 300);
  if (typeof input.support_online !== 'boolean') jsonError('Support availability must be a boolean.');
  await context.env.DB.prepare(
    `UPDATE site_settings SET site_status = ?, is_maintenance = ?, maintenance_title = ?,
       maintenance_message = ?, support_online = ?, site_name = ?, site_description = ?, updated_at = ?
     WHERE id = 1`,
  ).bind(input.site_status, Number(input.site_status === 'maintenance'), title, message,
    Number(input.support_online), siteName, description, now()).run();
  await audit(context, current.user.id, 'site_status_updated', 'site_settings', '1');
  return context.json(publicSettings(await context.env.DB.prepare('SELECT * FROM site_settings WHERE id = 1').first()));
});

app.get('/api/admin/support', async (context) => {
  await requireAdmin(context);
  const requests = await context.env.DB.prepare(
    `SELECT id, user_id, requester_email, subject, message, admin_reply, created_at, replied_at, category, priority, status, attachment_path
     FROM support_requests ORDER BY created_at DESC LIMIT 100`,
  ).all();
  return context.json({ requests: requests.results.map((item) => ({
    ...item,
    attachment_url: item.attachment_path ? fileUrl(context, 'support-attachments', item.attachment_path) : '',
  })) });
});

app.patch('/api/admin/support/:id', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  const reply = cleanString(input.admin_reply, 'Reply', 1, 3000);
  if (!['open', 'in_progress', 'resolved'].includes(input.status)) jsonError('Choose a valid support status.');
  const repliedAt = now();
  const update = await context.env.DB.prepare(
    'UPDATE support_requests SET admin_reply = ?, replied_at = ?, status = ? WHERE id = ?',
  ).bind(reply, repliedAt, input.status, context.req.param('id')).run();
  if (!update.meta.changes) jsonError('Support request not found.', 404);
  await audit(context, current.user.id, 'support_reply_updated', 'support_requests', context.req.param('id'));
  return context.json({ id: context.req.param('id'), admin_reply: reply, replied_at: repliedAt, status: input.status });
});

app.post('/api/admin', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  if (input.action === 'save-newsletter-draft' || input.action === 'send-newsletter') {
    const subject = cleanString(input.subject, 'Subject', 3, 200);
    const body = cleanString(input.body, 'Message', 1, 20000);
    const campaignId = input.campaignId == null ? null : String(input.campaignId);
    if (campaignId && !/^[0-9a-f-]{36}$/i.test(campaignId)) jsonError('Choose a valid newsletter draft.');
    if (input.action === 'send-newsletter') {
      const result = await sendNewsletter(context, current.user.id, subject, body, campaignId);
      await audit(context, current.user.id, 'newsletter_sent', 'newsletter_campaign', result.campaignId);
      return context.json({ ok: true, ...result });
    }
    const id = campaignId ?? crypto.randomUUID();
    const result = await context.env.DB.prepare(
      `INSERT INTO newsletter_campaigns (id, subject, body, status, sent_by)
       VALUES (?, ?, ?, 'draft', ?)
       ON CONFLICT(id) DO UPDATE SET subject = excluded.subject, body = excluded.body, sent_by = excluded.sent_by
       WHERE newsletter_campaigns.status = 'draft'`,
    ).bind(id, subject, body, current.user.id).run();
    if (!result.meta.changes) jsonError('Choose a valid newsletter draft.', 409);
    await audit(context, current.user.id, 'newsletter_draft_saved', 'newsletter_campaign', id);
    return context.json({ ok: true, campaignId: id });
  }
  if (input.action === 'user-management') {
    const targetId = input.targetUserId;
    const operation = input.operation;
    if (typeof targetId !== 'string' || !/^[0-9a-f-]{36}$/i.test(targetId)
      || !['promote', 'demote', 'ban', 'unban', 'delete'].includes(operation)) {
      jsonError('Choose a valid user and management action.');
    }
    if (targetId === current.user.id) jsonError('You cannot change or delete your own administrator account here.');
    const target = await context.env.DB.prepare(
      'SELECT id, emailVerified, twoFactorEnabled, role, banned FROM "user" WHERE id = ?',
    ).bind(targetId).first();
    if (!target) jsonError('The selected account was not found.', 404);
    if (['demote', 'delete', 'ban'].includes(operation) && target.role === 'admin') {
      const count = await context.env.DB.prepare(
        "SELECT COUNT(*) AS count FROM \"user\" WHERE role = 'admin' AND (banned = FALSE OR banned IS NULL OR banExpires <= ?)",
      ).bind(now()).first();
      if (count.count <= 1) jsonError('At least one available Super Admin must remain.', 409);
    }
    if (operation === 'promote' && (!bool(target.emailVerified) || !bool(target.twoFactorEnabled))) {
      jsonError('Promote only an email-confirmed account with verified authenticator MFA.');
    }
    if (operation === 'delete') {
      for (const bucket of fileBuckets) {
        let cursor;
        do {
          const objects = await context.env.FILES.list({
            prefix: `${bucket}/${targetId}/`,
            limit: 1000,
            cursor,
          });
          if (objects.objects.length) {
            await context.env.FILES.delete(objects.objects.map((object) => object.key));
          }
          cursor = objects.truncated ? objects.cursor : undefined;
        } while (cursor);
      }
      await context.env.DB.prepare('DELETE FROM "user" WHERE id = ?').bind(targetId).run();
    } else if (operation === 'ban' || operation === 'unban') {
      await context.env.DB.prepare(
        'UPDATE "user" SET banned = ?, banReason = ?, banExpires = ?, updatedAt = ? WHERE id = ?',
      ).bind(Number(operation === 'ban'), operation === 'ban' ? 'Banned by administrator' : null,
        operation === 'ban' ? new Date(Date.now() + 1000 * 60 * 60 * 24 * 3650).toISOString() : null,
        now(), targetId).run();
    } else {
      await context.env.DB.prepare('UPDATE "user" SET role = ?, updatedAt = ? WHERE id = ?')
        .bind(operation === 'promote' ? 'admin' : 'user', now(), targetId).run();
    }
    await audit(context, current.user.id, `user_${operation}`, 'user', targetId);
    return context.json({ ok: true });
  }
  jsonError('Unsupported administrator action.');
});

app.post('/api/admin/posts/:id', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  const status = input.status;
  if (!['approved', 'rejected'].includes(status)) jsonError('Choose a valid moderation action.');
  const note = status === 'rejected'
    ? cleanString(input.moderation_note ?? '', 'Review note', 0, 3000) || null
    : null;
  const result = await context.env.DB.prepare(
    `UPDATE user_posts SET status = ?, featured = ?, moderation_note = ?, reviewed_at = ?, updated_at = ?
     WHERE id = ? AND status = 'pending'`,
  ).bind(status, Number(status === 'approved' && input.featured === true), note,
    now(), now(), context.req.param('id')).run();
  if (!result.meta.changes) jsonError('Pending post not found.', 404);
  const post = await context.env.DB.prepare('SELECT user_id FROM user_posts WHERE id = ?').bind(context.req.param('id')).first();
  await audit(context, current.user.id, `post_${status}`, 'user_posts', context.req.param('id'));
  return context.json({ ok: true, userId: post.user_id });
});

app.patch('/api/admin/posts/:id', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  const title = cleanString(input.title, 'Title', 3, 160);
  const content = cleanString(input.content, 'Content', 20, 20000);
  const category = input.category;
  if (!['announcement', 'story', 'question', 'project', 'other'].includes(category)) jsonError('Choose a valid post category.');
  const result = await context.env.DB.prepare(
    `UPDATE user_posts SET title = ?, content = ?, category = ?, updated_at = ?
     WHERE id = ? AND status = 'pending'`,
  ).bind(title, content, category, now(), context.req.param('id')).run();
  if (!result.meta.changes) jsonError('Pending post not found.', 404);
  await audit(context, current.user.id, 'post_updated', 'user_posts', context.req.param('id'));
  return context.json({ ok: true });
});

app.post('/api/admin/announcements', async (context) => {
  const current = await requireAdmin(context);
  const input = await bodyJson(context);
  const title = cleanString(input.title, 'Title', 3, 160);
  const body = cleanString(input.body, 'Message', 1, 10000);
  const id = crypto.randomUUID();
  await context.env.DB.prepare(
    'INSERT INTO announcements (id, title, body, published, published_at, created_by) VALUES (?, ?, ?, 1, ?, ?)',
  ).bind(id, title, body, now(), current.user.id).run();
  await audit(context, current.user.id, 'announcement_published', 'announcements', id);
  return context.json({ id }, 201);
});

app.delete('/api/admin/announcements/:id', async (context) => {
  const current = await requireAdmin(context);
  const id = context.req.param('id');
  const result = await context.env.DB.prepare('DELETE FROM announcements WHERE id = ?').bind(id).run();
  if (!result.meta.changes) jsonError('Announcement not found.', 404);
  await audit(context, current.user.id, 'announcement_deleted', 'announcements', id);
  return context.json({ ok: true });
});

app.get('/api/mcp/check', async (context) => {
  await requireMcp(context);
  const row = await context.env.DB.prepare('SELECT site_status FROM site_settings WHERE id = 1').first();
  await context.env.FILES.list({ limit: 1 });
  return context.json({
    configured: true,
    storage: 'cloudflare-d1',
    schemaApplied: Boolean(row),
    r2Available: true,
  });
});

app.get('/api/mcp/settings', async (context) => {
  await requireMcp(context);
  const row = await context.env.DB.prepare('SELECT * FROM site_settings WHERE id = 1').first();
  if (!row) jsonError('The D1 site_settings row is missing.', 503);
  return context.json(publicSettings(row));
});

app.put('/api/mcp/settings', async (context) => {
  await requireMcp(context);
  const input = await bodyJson(context);
  const isMaintenance = input.isMaintenance;
  if (typeof isMaintenance !== 'boolean') jsonError('isMaintenance must be a boolean.');
  const title = cleanString(input.title, 'Title', 1, 120);
  const message = cleanString(input.message, 'Message', 1, 500);
  if (input.supportOnline !== undefined && typeof input.supportOnline !== 'boolean') {
    jsonError('supportOnline must be a boolean.');
  }
  await context.env.DB.prepare(
    `UPDATE site_settings SET site_status = ?, is_maintenance = ?, maintenance_title = ?,
       maintenance_message = ?, support_online = COALESCE(?, support_online), updated_at = ?
     WHERE id = 1`,
  ).bind(isMaintenance ? 'maintenance' : 'live', Number(isMaintenance), title, message,
    input.supportOnline === undefined ? null : Number(input.supportOnline), now()).run();
  return context.json(publicSettings(await context.env.DB.prepare('SELECT * FROM site_settings WHERE id = 1').first()));
});

app.get('/api/mcp/support', async (context) => {
  await requireMcp(context);
  const requests = await context.env.DB.prepare(
    `SELECT id, user_id, requester_email, subject, message, admin_reply, created_at, replied_at,
       category, priority, status FROM support_requests ORDER BY created_at DESC LIMIT 100`,
  ).all();
  return context.json({ requests: requests.results });
});

app.post('/api/mcp/support/:id/reply', async (context) => {
  await requireMcp(context);
  const { reply } = await bodyJson(context);
  const text = cleanString(reply, 'Reply', 1, 3000);
  const timestamp = now();
  const id = context.req.param('id');
  const result = await context.env.DB.prepare(
    'UPDATE support_requests SET admin_reply = ?, replied_at = ? WHERE id = ?',
  ).bind(text, timestamp, id).run();
  if (!result.meta.changes) jsonError('Support request not found.', 404);
  await audit(context, null, 'support_reply_updated', 'support_requests', id);
  const request = await context.env.DB.prepare(
    'SELECT id, user_id, requester_email, subject, message, admin_reply, created_at, replied_at, category, priority, status FROM support_requests WHERE id = ?',
  ).bind(id).first();
  return context.json(request);
});

app.post('/api/mcp/users/grant-admin', async (context) => {
  await requireMcp(context);
  const { email, confirmationEmail } = await bodyJson(context);
  const address = cleanString(email, 'Email', 3, 254).toLowerCase();
  if (!emailPattern.test(address) || typeof confirmationEmail !== 'string'
    || confirmationEmail.trim().toLowerCase() !== address) {
    jsonError('Repeat the target email exactly to confirm administrator access.');
  }
  const user = await context.env.DB.prepare(
    'SELECT id, emailVerified, twoFactorEnabled, role FROM "user" WHERE lower(email) = ?',
  ).bind(address).first();
  if (!user) jsonError('No account with that email was found.', 404);
  if (!bool(user.emailVerified)) jsonError('Confirm this account email before granting administrator access.');
  if (!bool(user.twoFactorEnabled)) jsonError('Enable and verify authenticator MFA before granting administrator access.');
  await context.env.DB.prepare('UPDATE "user" SET role = ?, updatedAt = ? WHERE id = ?')
    .bind('admin', now(), user.id).run();
  await audit(context, null, 'user_promote', 'user', user.id);
  return context.json({
    updated: true,
    userId: user.id,
    email: address,
    role: 'super_admin',
    note: 'Sign out and sign back in to refresh the administrator role.',
  });
});

app.post('/api/account/password-reset-complete', async (context) => {
  const current = await requireUser(context, { allowPasswordReset: true });
  await context.env.DB.prepare(
    'UPDATE "user" SET forcePasswordReset = FALSE, updatedAt = ? WHERE id = ?',
  ).bind(now(), current.user.id).run();
  return context.json({ ok: true });
});

app.post('/api/account/delete', async (context) => {
  const current = await requireUser(context);
  const userId = current.user.id;
  for (const bucket of fileBuckets) {
    let cursor;
    do {
      const objects = await context.env.FILES.list({
        prefix: `${bucket}/${userId}/`,
        limit: 1000,
        cursor,
      });
      if (objects.objects.length) {
        await context.env.FILES.delete(objects.objects.map((object) => object.key));
      }
      cursor = objects.truncated ? objects.cursor : undefined;
    } while (cursor);
  }
  await context.env.DB.prepare('DELETE FROM "user" WHERE id = ?').bind(userId).run();
  return context.json({ deleted: true });
});

app.notFound((context) => context.json({ error: 'Route not found.' }, 404));
app.onError((error, context) => {
  if (error instanceof HTTPException) {
    return context.json({ error: error.message }, error.status);
  }
  if (databaseUnavailableCodes.has(error?.code) || databaseUnavailableCodes.has(error?.cause?.code)) {
    console.error('Database temporarily unavailable.', error);
    return context.json({ error: 'The database is temporarily unavailable. Please try again shortly.' }, 503);
  }
  console.error('Worker request failed.', error);
  return context.json({ error: 'The request could not be completed. Please try again later.' }, 500);
});

export default app;
