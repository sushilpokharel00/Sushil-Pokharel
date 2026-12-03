import assert from 'node:assert/strict';
import test from 'node:test';
import { listSupportRequests, replyToSupportRequest } from './support-inbox.js';

const config = {
  apiUrl: 'https://api.sushilpokharel00.com.np',
  apiToken: 'test-token-with-more-than-thirty-two-characters',
};

function jsonResponse(status, value) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => value,
  };
}

const request = {
  id: '6fded093-9627-4e8b-b68e-3d5f90dfad41',
  user_id: 'fc6e5a5f-5d64-4d4b-a3d9-32e203d56a6e',
  requester_email: 'requester@example.com',
  subject: 'Help, please',
  message: 'I need assistance.',
  admin_reply: null,
  created_at: '2026-10-10T12:00:00Z',
  replied_at: null,
};

test('lists support requests through the authenticated Worker API', async () => {
  let requestUrl;
  let requestOptions;
  const result = await listSupportRequests(config, async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return jsonResponse(200, { requests: [request] });
  });

  assert.equal(requestUrl.pathname, '/api/mcp/support');
  assert.equal(requestOptions.headers.authorization, `Bearer ${config.apiToken}`);
  assert.equal(requestOptions.redirect, 'manual');
  assert.equal(result.requests.length, 1);
  assert.equal(JSON.stringify(result).includes(config.apiToken), false);
});

test('replies to support requests and validates input before calling the Worker', async () => {
  let requestUrl;
  let requestBody;
  const result = await replyToSupportRequest({
    requestId: request.id,
    reply: '  We can help with that.  ',
  }, config, async (url, options) => {
    requestUrl = new URL(url);
    requestBody = JSON.parse(options.body);
    return jsonResponse(200, {
      ...request,
      admin_reply: requestBody.reply,
      replied_at: '2026-10-10T12:10:00Z',
    });
  });

  assert.equal(requestUrl.pathname, `/api/mcp/support/${request.id}/reply`);
  assert.deepEqual(requestBody, { reply: 'We can help with that.' });
  assert.equal(result.updated, true);
  assert.equal(result.request.admin_reply, 'We can help with that.');

  await assert.rejects(replyToSupportRequest({ requestId: 'bad-id', reply: 'Hello' }, config), /valid UUID/);
  await assert.rejects(replyToSupportRequest({ requestId: request.id, reply: '  ' }, config), /between 1 and 3000/);
});

test('requires a valid MCP token and rejects Worker redirects', async () => {
  await assert.rejects(listSupportRequests({ apiUrl: config.apiUrl, apiToken: '' }), /MCP_API_TOKEN/);
  await assert.rejects(
    listSupportRequests(config, async () => jsonResponse(307, {})),
    /redirects are not allowed/,
  );
});
