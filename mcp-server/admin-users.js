import { McpApiError, mcpApiRequest } from './api-client.js';

export async function grantSiteAdmin(
  { email, confirmationEmail },
  config = {},
  fetchImpl = fetch,
) {
  if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    throw new TypeError('email must be a valid account email address.');
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (typeof confirmationEmail !== 'string'
    || confirmationEmail.trim().toLowerCase() !== normalizedEmail) {
    throw new TypeError('confirmationEmail must exactly match email to confirm the administrator change.');
  }
  try {
    return await mcpApiRequest({
      ...config,
      path: '/api/mcp/users/grant-admin',
      method: 'POST',
      body: { email: normalizedEmail, confirmationEmail: confirmationEmail.trim() },
    }, fetchImpl);
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    throw new Error(error.message, { cause: error });
  }
}
