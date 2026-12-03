import { getMcpApiConfiguration, McpApiError, mcpApiRequest } from './api-client.js';

export class SiteSettingsError extends McpApiError {
  constructor(code, message) {
    super(code, message);
    this.name = 'SiteSettingsError';
  }
}

function toPublicResult(row) {
  if (!row) {
    return {
      configured: true,
      storage: 'cloudflare-d1',
      found: false,
      settings: null,
      recommendation: 'Apply schema.sql to the local and remote D1 databases.',
    };
  }
  return {
    configured: true,
    storage: 'cloudflare-d1',
    found: true,
    settings: {
      status: row.site_status,
      isMaintenance: row.is_maintenance,
      title: row.maintenance_title,
      message: row.maintenance_message,
      supportOnline: row.support_online,
      updatedAt: row.updated_at,
    },
    recommendation: 'Site settings are stored in Cloudflare D1. Use this trusted local MCP server or the MFA-protected admin dashboard to change them.',
  };
}

export async function readSiteSettings(config = {}, fetchImpl = fetch) {
  const project = getMcpApiConfiguration(config);
  try {
    const row = await mcpApiRequest({
      ...project,
      path: '/api/mcp/settings',
    }, fetchImpl);
    return toPublicResult(row);
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    throw new SiteSettingsError(error.code, error.message);
  }
}

export async function checkSiteStorage(config = {}, fetchImpl = fetch) {
  let project;
  try {
    project = getMcpApiConfiguration(config);
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    return {
      configured: false,
      storage: 'cloudflare-d1',
      storageReady: false,
      migrationApplied: null,
      mcpWriteToolsConfigured: false,
      error: { code: error.code, message: error.message },
      recommendation: 'Set MCP_API_URL and MCP_API_TOKEN in the trusted local MCP server environment.',
    };
  }

  try {
    const result = await mcpApiRequest({
      ...project,
      path: '/api/mcp/check',
    }, fetchImpl);
    return {
      configured: true,
      storage: 'cloudflare-d1',
      storageReady: result.schemaApplied && result.r2Available,
      migrationApplied: result.schemaApplied,
      mcpWriteToolsConfigured: true,
      recommendation: 'D1 schema and the R2 binding are available to the Worker.',
    };
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    return {
      configured: error.code !== 'configuration_invalid',
      storage: 'cloudflare-d1',
      storageReady: false,
      migrationApplied: error.code === 'api_unavailable' ? null : false,
      mcpWriteToolsConfigured: true,
      error: { code: error.code, message: error.message },
      recommendation: error.code === 'access_rejected'
        ? 'Check the MCP_API_TOKEN secret configured on the Worker and in the local MCP environment.'
        : 'Check the Worker deployment, D1 schema, and R2 binding.',
    };
  }
}

export async function updateSiteSettings(
  { isMaintenance, title, message, supportOnline },
  config = {},
  fetchImpl = fetch,
) {
  if (typeof isMaintenance !== 'boolean') throw new TypeError('isMaintenance must be true or false.');
  if (typeof title !== 'string' || title.trim().length < 1 || title.trim().length > 120) {
    throw new TypeError('title must contain between 1 and 120 characters.');
  }
  if (typeof message !== 'string' || message.trim().length < 1 || message.trim().length > 500) {
    throw new TypeError('message must contain between 1 and 500 characters.');
  }
  if (supportOnline !== undefined && typeof supportOnline !== 'boolean') {
    throw new TypeError('supportOnline must be true or false.');
  }
  const project = getMcpApiConfiguration(config);
  try {
    const row = await mcpApiRequest({
      ...project,
      path: '/api/mcp/settings',
      method: 'PUT',
      body: { isMaintenance, title: title.trim(), message: message.trim(), supportOnline },
    }, fetchImpl);
    return {
      configured: true,
      storage: 'cloudflare-d1',
      updated: true,
      settings: toPublicResult(row).settings,
    };
  } catch (error) {
    if (!(error instanceof McpApiError)) throw error;
    throw new SiteSettingsError(error.code, error.message);
  }
}
