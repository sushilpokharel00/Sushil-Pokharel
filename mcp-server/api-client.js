import './load-env.js';

const requestTimeoutMs = 10_000;

export class McpApiError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'McpApiError';
    this.code = code;
  }
}

export function getMcpApiConfiguration({
  apiUrl = process.env.MCP_API_URL,
  apiToken = process.env.MCP_API_TOKEN,
} = {}) {
  let url;
  try {
    url = new URL(apiUrl);
  } catch {
    throw new McpApiError('configuration_missing', 'Set MCP_API_URL to the Cloudflare Worker API origin.');
  }
  if (
    !['https:', 'http:'].includes(url.protocol)
    || url.username
    || url.password
    || url.pathname !== '/'
    || url.search
    || url.hash
    || (url.protocol === 'http:' && !['localhost', '127.0.0.1'].includes(url.hostname))
  ) {
    throw new McpApiError('configuration_invalid', 'MCP_API_URL must be an HTTPS Worker origin (HTTP is allowed for localhost).');
  }
  if (typeof apiToken !== 'string' || apiToken.trim().length < 32) {
    throw new McpApiError('token_missing', 'Set MCP_API_TOKEN in the trusted local MCP server environment.');
  }
  return { apiUrl: url, apiToken: apiToken.trim() };
}

export async function mcpApiRequest(
  { path, method = 'GET', body, ...configuration },
  fetchImpl = fetch,
) {
  const { apiUrl, apiToken } = getMcpApiConfiguration(configuration);
  const headers = {
    accept: 'application/json',
    authorization: `Bearer ${apiToken}`,
  };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetchImpl(new URL(path, apiUrl), {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    redirect: 'manual',
    signal: AbortSignal.timeout(requestTimeoutMs),
  });
  if (response.status >= 300 && response.status < 400) {
    throw new McpApiError('redirect_rejected', 'The Worker redirected an authenticated MCP request; redirects are not allowed.');
  }
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    const message = typeof result?.error === 'string'
      ? result.error
      : `The Worker rejected the MCP request (HTTP ${response.status}).`;
    throw new McpApiError(response.status === 401 || response.status === 403 ? 'access_rejected' : 'api_unavailable', message);
  }
  return response.json();
}
