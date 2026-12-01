import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

const siteUrl = 'https://sushilpokharel00.com.np';
const allowedOrigin = siteUrl;
const publicSettingsColumns = [
  'site_status',
  'is_maintenance',
  'maintenance_title',
  'maintenance_message',
  'support_online',
  'site_name',
  'site_description',
  'updated_at',
].join(',');

const publicPages = [
  { route: '/', description: 'Home page and current website status.' },
  { route: '/terms', description: 'Terms and conditions.' },
  { route: '/privacy', description: 'Privacy policy.' },
  { route: '/disclaimer', description: 'Website disclaimer.' },
  { route: '/contact', description: 'Contact options.' },
  { route: '/support', description: 'Support information.' },
  { route: '/app', description: 'Android app information and download.' },
  { route: '/status', description: 'Public service status dashboard.' },
  { route: '/posts', description: 'Published community posts.' },
  { route: '/beta', description: 'Beta access information and request form.' },
];

function getProjectUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Public site status is not configured: SUPABASE_URL must be an HTTPS Supabase project URL.');
  }

  if (
    url.protocol !== 'https:' ||
    !/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname) ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('Public site status is not configured: SUPABASE_URL must be an HTTPS Supabase project URL.');
  }

  return url;
}

export async function readPublicSiteStatus({ supabaseUrl, anonKey }, fetchImpl = fetch) {
  if (typeof anonKey !== 'string' || !anonKey.trim()) {
    throw new Error('Public site status is not configured: SUPABASE_ANON_KEY is missing.');
  }

  const projectUrl = getProjectUrl(supabaseUrl);
  const endpoint = new URL('/rest/v1/site_settings', projectUrl);
  endpoint.searchParams.set('id', 'eq.1');
  endpoint.searchParams.set('select', publicSettingsColumns);

  const response = await fetchImpl(endpoint, {
    headers: {
      accept: 'application/json',
      apikey: anonKey.trim(),
      authorization: `Bearer ${anonKey.trim()}`,
    },
    redirect: 'manual',
    signal: AbortSignal.timeout(8000),
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error('Supabase redirected the public site status request; redirects are not allowed.');
  }
  if (!response.ok) {
    throw new Error(`Could not read public site status from Supabase (HTTP ${response.status}).`);
  }

  const rows = await response.json();
  if (!Array.isArray(rows) || rows.length !== 1) {
    throw new Error('Supabase returned an unexpected public site status response.');
  }

  const [settings] = rows;
  if (
    !['live', 'maintenance', 'offline'].includes(settings.site_status) ||
    typeof settings.is_maintenance !== 'boolean' ||
    typeof settings.maintenance_title !== 'string' ||
    typeof settings.maintenance_message !== 'string' ||
    typeof settings.support_online !== 'boolean' ||
    typeof settings.site_name !== 'string' ||
    typeof settings.site_description !== 'string' ||
    typeof settings.updated_at !== 'string'
  ) {
    throw new Error('Supabase returned invalid public site status data.');
  }

  return {
    siteName: settings.site_name,
    description: settings.site_description,
    status: settings.site_status,
    isMaintenance: settings.is_maintenance,
    maintenanceTitle: settings.maintenance_title,
    maintenanceMessage: settings.maintenance_message,
    supportOnline: settings.support_online,
    updatedAt: settings.updated_at,
  };
}

export function createWebsiteMcpServer({ getEnv, fetchImpl } = {}) {
  const readEnv = getEnv ?? ((name) => globalThis.Deno?.env.get(name) ?? globalThis.process?.env?.[name]);
  const server = new McpServer({
    name: 'sushil-pokharel-website',
    version: '1.0.0',
  });

  server.registerTool(
    'get_website_overview',
    {
      title: 'Get website overview',
      description: 'Read a short overview of the public Sushil Pokharel website and its major features.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          name: 'Sushil Pokharel',
          url: siteUrl,
          summary: 'A personal website with site policies, contact and support options, Android app information, community posts, and account and beta-access features.',
          pages: publicPages.map(({ route }) => `${siteUrl}${route === '/' ? '/' : route}`),
        }, null, 2),
      }],
    }),
  );

  server.registerTool(
    'list_public_pages',
    {
      title: 'List public website pages',
      description: 'List public website routes with a short description of each page.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(publicPages, null, 2) }],
    }),
  );

  server.registerTool(
    'get_public_site_status',
    {
      title: 'Get public website status',
      description: 'Read the public website status and support availability using the Supabase anon key only. Does not expose private account or support-request data.',
      inputSchema: {},
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        openWorldHint: false,
      },
    },
    async () => {
      const status = await readPublicSiteStatus({
        supabaseUrl: readEnv('SUPABASE_URL'),
        anonKey: readEnv('SUPABASE_ANON_KEY') ?? readEnv('SUPABASE_PUBLISHABLE_KEY'),
      }, fetchImpl);
      return {
        content: [{ type: 'text', text: JSON.stringify(status, null, 2) }],
      };
    },
  );

  return server;
}

function corsHeaders(origin) {
  const headers = new Headers({
    'cache-control': 'no-store',
    vary: 'Origin',
  });
  if (origin === allowedOrigin) {
    headers.set('access-control-allow-origin', allowedOrigin);
    headers.set('access-control-allow-headers', 'authorization, content-type, last-event-id, mcp-protocol-version, mcp-session-id');
    headers.set('access-control-allow-methods', 'DELETE, GET, OPTIONS, POST');
    headers.set('access-control-expose-headers', 'mcp-protocol-version, mcp-session-id');
  }
  return headers;
}

export function createMcpHttpHandler(options = {}) {
  return async (request) => {
    const origin = request.headers.get('origin');
    if (origin && origin !== allowedOrigin) {
      return new Response(JSON.stringify({ error: 'Origin is not allowed.' }), {
        status: 403,
        headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      });
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...Object.fromEntries(corsHeaders(origin)),
          'access-control-max-age': '86400',
        },
      });
    }

    const server = createWebsiteMcpServer(options);
    const transport = new WebStandardStreamableHTTPServerTransport({
      sessionIdGenerator: undefined,
      enableJsonResponse: true,
      maxRequestBodySize: 64 * 1024,
    });

    await server.connect(transport);
    const response = await transport.handleRequest(request);
    const headers = new Headers(response.headers);
    for (const [name, value] of corsHeaders(origin)) {
      headers.set(name, value);
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  };
}
