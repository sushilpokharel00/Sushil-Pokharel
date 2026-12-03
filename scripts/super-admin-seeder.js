import { getMcpApiConfiguration, mcpApiRequest } from '../mcp-server/api-client.js';

export const DEFAULT_SUPER_ADMIN_EMAIL = 'admin@sushilpokharel00.com.np';

function getAdminEmail(value = DEFAULT_SUPER_ADMIN_EMAIL) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new TypeError('SUPER_ADMIN_EMAIL must be a valid email address.');
  }
  return email;
}

export async function seedSuperAdmin(environment, fetchImpl = fetch) {
  const { apiUrl, apiToken } = getMcpApiConfiguration({
    apiUrl: environment.MCP_API_URL,
    apiToken: environment.MCP_API_TOKEN,
  });
  const email = getAdminEmail(environment.SUPER_ADMIN_EMAIL);
  const result = await mcpApiRequest({
    apiUrl,
    apiToken,
    path: '/api/mcp/users/grant-admin',
    method: 'POST',
    body: { email, confirmationEmail: email },
  }, fetchImpl);
  return {
    action: 'promoted',
    email: result.email,
    role: result.role,
    note: result.note,
  };
}
