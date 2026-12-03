import assert from 'node:assert/strict';
import test from 'node:test';
import { checkSiteStorage, readSiteSettings, updateSiteSettings } from './site-settings.js';

const config = {
  apiUrl: 'https://api.example.com',
  apiToken: 'test-token-with-more-than-thirty-two-characters',
};

function jsonResponse(status, value) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => value,
  };
}

const row = {
  site_status: 'live',
  is_maintenance: false,
  maintenance_title: 'We are open',
  maintenance_message: 'Welcome back.',
  support_online: true,
  updated_at: '2026-10-08T12:00:00Z',
};

test('reads website settings from the Worker without returning credentials', async () => {
  let requestUrl;
  let requestOptions;
  const result = await readSiteSettings(config, async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return jsonResponse(200, row);
  });

  assert.equal(requestUrl.pathname, '/api/mcp/settings');
  assert.equal(requestOptions.method, 'GET');
  assert.equal(requestOptions.headers.authorization, `Bearer ${config.apiToken}`);
  assert.equal(requestOptions.redirect, 'manual');
  assert.deepEqual(result.settings, {
    status: 'live',
    isMaintenance: false,
    title: 'We are open',
    message: 'Welcome back.',
    supportOnline: true,
    updatedAt: row.updated_at,
  });
  assert.equal(result.storage, 'cloudflare-d1');
  assert.equal(JSON.stringify(result).includes(config.apiToken), false);
});

test('checks D1 schema and R2 readiness without exposing the token', async () => {
  const result = await checkSiteStorage(config, async (url) => {
    assert.equal(new URL(url).pathname, '/api/mcp/check');
    return jsonResponse(200, { schemaApplied: true, r2Available: true });
  });
  assert.equal(result.storageReady, true);
  assert.equal(result.migrationApplied, true);
  assert.equal(result.mcpWriteToolsConfigured, true);
  assert.equal(JSON.stringify(result).includes(config.apiToken), false);

  const missingConfig = await checkSiteStorage({ apiUrl: '', apiToken: '' });
  assert.equal(missingConfig.configured, false);
  assert.equal(missingConfig.storageReady, false);
  assert.equal(missingConfig.migrationApplied, null);
});

test('requires a valid Worker origin and a private MCP token', async () => {
  await assert.rejects(readSiteSettings({ apiUrl: config.apiUrl, apiToken: '' }), /MCP_API_TOKEN/);
  await assert.rejects(
    readSiteSettings({ ...config, apiUrl: 'https://attacker.example/path' }),
    /HTTPS Worker origin/,
  );
  await assert.rejects(
    readSiteSettings({ ...config, apiUrl: 'http://attacker.example' }),
    /HTTPS Worker origin/,
  );
});

test('surfaces Worker errors and refuses redirects', async () => {
  await assert.rejects(
    readSiteSettings(config, async () => jsonResponse(403, { error: 'Access denied.' })),
    /Access denied/,
  );
  await assert.rejects(
    readSiteSettings(config, async () => jsonResponse(307, {})),
    /redirects are not allowed/,
  );
});

test('updates site settings through the privileged Worker endpoint', async () => {
  let requestUrl;
  let requestOptions;
  const result = await updateSiteSettings({
    isMaintenance: true,
    title: 'Planned maintenance',
    message: 'Back soon.',
  }, config, async (url, options) => {
    requestUrl = new URL(url);
    requestOptions = options;
    return jsonResponse(200, {
      ...row,
      site_status: 'maintenance',
      is_maintenance: true,
      maintenance_title: 'Planned maintenance',
      maintenance_message: 'Back soon.',
      support_online: false,
    });
  });

  assert.equal(requestUrl.pathname, '/api/mcp/settings');
  assert.equal(requestOptions.method, 'PUT');
  assert.deepEqual(JSON.parse(requestOptions.body), {
    isMaintenance: true,
    title: 'Planned maintenance',
    message: 'Back soon.',
  });
  assert.equal(result.updated, true);
  assert.equal(result.settings.title, 'Planned maintenance');
  assert.equal(JSON.stringify(result).includes(config.apiToken), false);
});

test('validates update values before making the request and accepts support status', async () => {
  await assert.rejects(updateSiteSettings({
    isMaintenance: true,
    title: ' ',
    message: 'Back soon.',
  }, config, async () => {
    throw new Error('fetch must not be called');
  }), /title must contain/);

  let requestBody;
  await updateSiteSettings({
    isMaintenance: false,
    title: 'Open',
    message: 'Welcome.',
    supportOnline: true,
  }, config, async (_url, options) => {
    requestBody = JSON.parse(options.body);
    return jsonResponse(200, { ...row, site_status: 'live', support_online: true });
  });
  assert.equal(requestBody.supportOnline, true);
});
