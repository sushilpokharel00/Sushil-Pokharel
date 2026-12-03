import assert from 'node:assert/strict';
import test from 'node:test';
import { getAuthorizedUploadTarget } from './vercel-upload.js';

test('allows authenticated users to upload only within a supported personal bucket', () => {
  assert.deepEqual(
    getAuthorizedUploadTarget('avatars/user-1/avatar.webp', 'user-1'),
    { bucket: 'avatars', path: 'user-1/avatar.webp' },
  );
  assert.deepEqual(
    getAuthorizedUploadTarget('support-attachments/user-1/ticket.png', 'user-1'),
    { bucket: 'support-attachments', path: 'user-1/ticket.png' },
  );
});

test('rejects uploads outside the owner prefix, outside known buckets, or through traversal', () => {
  assert.equal(getAuthorizedUploadTarget('avatars/user-2/avatar.webp', 'user-1'), null);
  assert.equal(getAuthorizedUploadTarget('public/user-1/file.png', 'user-1'), null);
  assert.equal(getAuthorizedUploadTarget('avatars/user-1/../user-2/file.png', 'user-1'), null);
  assert.equal(getAuthorizedUploadTarget('avatars/user-1//file.png', 'user-1'), null);
  assert.equal(getAuthorizedUploadTarget('avatars/user-1\\..\\user-2/file.png', 'user-1'), null);
});
