import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_SUPER_ADMIN_EMAIL, seedSuperAdmin } from './super-admin-seeder.js';

const environment = {
  MCP_API_URL: 'https://api.sushilpokharel00.com.np',
  MCP_API_TOKEN: 'test-token-with-more-than-thirty-two-characters',
};

function jsonResponse(status, value) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => value,
  };
}

test('promotes the configured account through the authenticated Worker API', async () => {
  let requestUrl;
  let requestOptions;
  const result = await seedSuperAdmin(environment, async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return jsonResponse(200, {
      email: DEFAULT_SUPER_ADMIN_EMAIL,
      role: 'super_admin',
      note: 'Sign out and sign back in to refresh the administrator role.',
    });
  });

  assert.equal(requestUrl.pathname, '/api/mcp/users/grant-admin');
  assert.equal(requestOptions.headers.authorization, `Bearer ${environment.MCP_API_TOKEN}`);
  assert.deepEqual(JSON.parse(requestOptions.body), {
    email: DEFAULT_SUPER_ADMIN_EMAIL,
    confirmationEmail: DEFAULT_SUPER_ADMIN_EMAIL,
  });
  assert.equal(result.action, 'promoted');
  assert.equal(result.email, DEFAULT_SUPER_ADMIN_EMAIL);
  assert.equal(result.role, 'super_admin');
  assert.equal(JSON.stringify(result).includes(environment.MCP_API_TOKEN), false);
});

test('normalizes the configured email and rejects an invalid address before calling the API', async () => {
  const result = await seedSuperAdmin({
    ...environment,
    SUPER_ADMIN_EMAIL: ' Admin@Example.com ',
  }, async () => jsonResponse(200, { email: 'admin@example.com', role: 'super_admin' }));
  assert.equal(result.email, 'admin@example.com');

  await assert.rejects(seedSuperAdmin({
    ...environment,
    SUPER_ADMIN_EMAIL: 'not-an-email',
  }, async () => {
    throw new Error('fetch must not be called');
  }), /valid email address/);
});

test('requires a valid Worker configuration and reports API failures', async () => {
  await assert.rejects(seedSuperAdmin({
    ...environment,
    MCP_API_TOKEN: '',
  }), /MCP_API_TOKEN/);
  await assert.rejects(seedSuperAdmin({
    ...environment,
    MCP_API_URL: 'not-a-url',
  }), /MCP_API_URL/);
  await assert.rejects(seedSuperAdmin(environment, async () => jsonResponse(403, { error: 'Access denied.' })), /Access denied/);
});
