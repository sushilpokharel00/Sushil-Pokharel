import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';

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

export async function handlePublicMcp(request, env) {
  const server = new McpServer({
    name: 'sushil-pokharel-website',
    version: '2.0.0',
  });
  server.registerTool(
    'get_website_overview',
    {
      title: 'Get website overview',
      description: 'Read an overview of the public website and its major features.',
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async () => ({
      content: [{
        type: 'text',
        text: JSON.stringify({
          name: 'Sushil Pokharel',
          url: env.SITE_ORIGIN,
          summary: 'A personal website with site policies, contact and support options, Android app information, community posts, and account and beta-access features.',
          pages: publicPages.map(({ route }) => `${env.SITE_ORIGIN}${route === '/' ? '/' : route}`),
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
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async () => ({
      content: [{ type: 'text', text: JSON.stringify(publicPages, null, 2) }],
    }),
  );
  server.registerTool(
    'get_public_site_status',
    {
      title: 'Get public website status',
      description: 'Read only public website settings from Cloudflare D1.',
      inputSchema: {},
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async () => {
      const settings = await env.DB.prepare(
        `SELECT site_name, site_description, site_status, is_maintenance, maintenance_title,
          maintenance_message, support_online, updated_at FROM site_settings WHERE id = 1`,
      ).first();
      if (!settings) throw new Error('D1 site settings have not been initialized.');
      return {
        content: [{
          type: 'text',
          text: JSON.stringify({
            siteName: settings.site_name,
            description: settings.site_description,
            status: settings.site_status,
            isMaintenance: settings.is_maintenance === 1,
            maintenanceTitle: settings.maintenance_title,
            maintenanceMessage: settings.maintenance_message,
            supportOnline: settings.support_online === 1,
            updatedAt: settings.updated_at,
          }, null, 2),
        }],
      };
    },
  );

  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
    maxRequestBodySize: 64 * 1024,
  });
  await server.connect(transport);
  return transport.handleRequest(request);
}
