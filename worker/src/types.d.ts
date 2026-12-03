interface Env {
  DB: D1Database;
  FILES: R2Bucket;
  BETTER_AUTH_SECRET?: string;
  SITE_ORIGIN?: string;
  ALLOWED_ORIGINS?: string;
  RESEND_API_KEY?: string;
  NEWSLETTER_FROM_EMAIL?: string;
  NEWSLETTER_TOKEN_SECRET?: string;
  ANALYTICS_HASH_SECRET?: string;
  MCP_API_TOKEN?: string;
}
