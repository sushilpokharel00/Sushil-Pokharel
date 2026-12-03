import { McpApiError, mcpApiRequest } from './api-client.js';

export class SupportInboxError extends McpApiError {
  constructor(code, message) {
    super(code, message);
    this.name = 'SupportInboxError';
  }
}

export async function listSupportRequests(config = {}, fetchImpl = fetch) {
  try {
    const result = await mcpApiRequest({
      ...config,
      path: '/api/mcp/support',
    }, fetchImpl);
    if (!Array.isArray(result.requests)) {
      throw new Error('The Worker returned an unexpected support-inbox response.');
    }
    return {
      configured: true,
      requests: result.requests,
      limit: 100,
    };
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    throw new SupportInboxError(error.code, error.message);
  }
}

export async function replyToSupportRequest(
  { requestId, reply },
  config = {},
  fetchImpl = fetch,
) {
  if (typeof requestId !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    throw new TypeError('requestId must be a valid UUID.');
  }
  if (typeof reply !== 'string' || reply.trim().length < 1 || reply.trim().length > 3000) {
    throw new TypeError('reply must contain between 1 and 3000 characters.');
  }
  try {
    const request = await mcpApiRequest({
      ...config,
      path: `/api/mcp/support/${encodeURIComponent(requestId)}/reply`,
      method: 'POST',
      body: { reply: reply.trim() },
    }, fetchImpl);
    return {
      configured: true,
      updated: true,
      request,
    };
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    throw new SupportInboxError(error.code, error.message);
  }
}
