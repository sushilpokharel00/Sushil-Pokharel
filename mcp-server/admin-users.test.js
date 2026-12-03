import assert from 'node:assert/strict';
import test from 'node:test';
import { grantSiteAdmin } from './admin-users.js';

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

test('grants the admin role through the Worker with explicit email confirmation', async () => {
  let requestUrl;
  let requestOptions;
  const result = await grantSiteAdmin({
    email: 'ADMIN@example.com',
    confirmationEmail: 'admin@example.com',
  }, config, async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return jsonResponse(200, {
      updated: true,
      userId: 'user-123',
      email: 'admin@example.com',
      role: 'super_admin',
      note: 'Sign out and sign back in.',
    });
  });

  assert.equal(requestUrl.pathname, '/api/mcp/users/grant-admin');
  assert.equal(requestOptions.method, 'POST');
  assert.equal(requestOptions.headers.authorization, `Bearer ${config.apiToken}`);
  assert.deepEqual(JSON.parse(requestOptions.body), {
    email: 'admin@example.com',
    confirmationEmail: 'admin@example.com',
  });
  assert.equal(result.updated, true);
  assert.equal(result.role, 'super_admin');
  assert.equal(JSON.stringify(result).includes(config.apiToken), false);
});

test('does not make the privileged request unless emails exactly match', async () => {
  await assert.rejects(
    grantSiteAdmin({ email: 'admin@example.com', confirmationEmail: 'different@example.com' }, config, async () => {
      throw new Error('fetch must not be called');
    }),
    /must exactly match email/,
  );
});

test('requires a valid Worker endpoint and MCP token', async () => {
  await assert.rejects(
    grantSiteAdmin({
      email: 'admin@example.com',
      confirmationEmail: 'admin@example.com',
    }, { apiUrl: config.apiUrl, apiToken: '' }),
    /MCP_API_TOKEN/,
  );
  await assert.rejects(
    grantSiteAdmin({
      email: 'admin@example.com',
      confirmationEmail: 'admin@example.com',
    }, { ...config, apiUrl: 'https://attacker.example/path' }),
    /Worker origin/,
  );
});

test('surfaces Worker failures and rejects redirects', async () => {
  const input = { email: 'admin@example.com', confirmationEmail: 'admin@example.com' };
  await assert.rejects(
    grantSiteAdmin(input, config, async () => jsonResponse(403, { error: 'Access denied.' })),
    /Access denied/,
  );
  await assert.rejects(
    grantSiteAdmin(input, config, async () => jsonResponse(307, {})),
    /redirects are not allowed/,
  );
});
