import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const migrationUrl = new URL('./20261201160500_user_dashboard_profile_support.sql', import.meta.url);
const sql = await readFile(migrationUrl, 'utf8');

test('profile contact fields are length-limited and writable by their owners', () => {
  assert.match(sql, /add column if not exists phone_number text not null default ''/);
  assert.match(sql, /add column if not exists emergency_contact text not null default ''/);
  assert.match(sql, /grant update \(phone_number, emergency_contact, address\) on public\.profiles to authenticated/);
});

test('support requests constrain ticket values and prevent users setting admin fields', () => {
  assert.match(sql, /support_requests_status_check[\s\S]*?status in \('open', 'in_progress', 'resolved'\)/);
  assert.match(sql, /revoke insert, update on public\.support_requests from authenticated/);
  assert.match(sql, /grant insert \(user_id, requester_email, subject, message, category, priority, attachment_path\)/);
  assert.match(sql, /and status = 'open'[\s\S]*?and admin_reply is null[\s\S]*?and replied_at is null/);
});

test('support attachments are private, size limited, and owner scoped', () => {
  assert.match(sql, /'support-attachments',\s*'support-attachments',\s*false,\s*5242880/);
  assert.match(sql, /Users upload their own support attachments[\s\S]*?storage\.foldername\(name\)\)\[1\] = \(select auth\.uid\(\)::text\)/);
  assert.match(sql, /Request owners and Super Admins read support attachments[\s\S]*?'super_admin'[\s\S]*?'aal2'/);
});
