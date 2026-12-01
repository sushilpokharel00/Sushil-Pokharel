import assert from 'node:assert/strict';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import {
  createMcpHttpHandler,
  createWebsiteMcpServer,
  readPublicSiteStatus,
} from './server.js';

test('exposes only read-only public website tools over MCP', async () => {
  const server = createWebsiteMcpServer();
  const client = new Client({ name: 'website-mcp-test', version: '1.0.0' });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  try {
    await server.connect(serverTransport);
    await client.connect(clientTransport);
    const { tools } = await client.listTools();

    assert.deepEqual(tools.map(({ name }) => name).sort(), [
      'get_public_site_status',
      'get_website_overview',
      'list_public_pages',
    ]);
    assert.ok(tools.every(({ annotations }) => annotations?.readOnlyHint === true));
  } finally {
    await client.close();
  }
});

test('reads only the public site settings row with the anon key', async () => {
  let requestedUrl;
  let requestedHeaders;
  const status = await readPublicSiteStatus({
    supabaseUrl: 'https://project.supabase.co',
    anonKey: 'public-anon-key',
  }, async (url, options) => {
    requestedUrl = new URL(url);
    requestedHeaders = options.headers;
    return new Response(JSON.stringify([{
      site_status: 'live',
      is_maintenance: false,
      maintenance_title: 'Open',
      maintenance_message: 'Welcome.',
      support_online: true,
      site_name: 'Sushil Pokharel',
      site_description: 'Public site description.',
      updated_at: '2026-01-01T00:00:00Z',
    }]), { status: 200 });
  });

  assert.equal(requestedUrl.pathname, '/rest/v1/site_settings');
  assert.equal(requestedUrl.searchParams.get('id'), 'eq.1');
  assert.equal(requestedHeaders.apikey, 'public-anon-key');
  assert.equal(status.status, 'live');
  assert.equal(status.supportOnline, true);
  assert.equal('serviceRoleKey' in requestedHeaders, false);
});

test('rejects invalid MCP origins before handling requests', async () => {
  const handler = createMcpHttpHandler();
  const response = await handler(new Request('https://example.test/mcp', {
    method: 'POST',
    headers: {
      origin: 'https://untrusted.example',
      'content-type': 'application/json',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
  }));

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), { error: 'Origin is not allowed.' });
});

test('serves MCP initialization and tool discovery over stateless HTTP', async () => {
  const handler = createMcpHttpHandler();
  const headers = {
    accept: 'application/json, text/event-stream',
    'content-type': 'application/json',
  };
  const initializeResponse = await handler(new Request('https://example.test/mcp', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-11-25',
        capabilities: {},
        clientInfo: { name: 'website-mcp-test', version: '1.0.0' },
      },
    }),
  }));
  const initialize = await initializeResponse.json();

  assert.equal(initializeResponse.status, 200);
  assert.equal(initialize.result.serverInfo.name, 'sushil-pokharel-website');

  const toolsResponse = await handler(new Request('https://example.test/mcp', {
    method: 'POST',
    headers: {
      ...headers,
      'mcp-protocol-version': initialize.result.protocolVersion,
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }),
  }));
  const tools = await toolsResponse.json();

  assert.equal(toolsResponse.status, 200);
  assert.deepEqual(tools.result.tools.map(({ name }) => name).sort(), [
    'get_public_site_status',
    'get_website_overview',
    'list_public_pages',
  ]);
});
