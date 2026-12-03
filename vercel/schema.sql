CREATE TABLE IF NOT EXISTS "user" (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE,
  image TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL,
  username TEXT UNIQUE,
  "displayUsername" TEXT,
  "twoFactorEnabled" BOOLEAN,
  role TEXT NOT NULL DEFAULT 'user',
  banned BOOLEAN,
  "banReason" TEXT,
  "banExpires" TIMESTAMPTZ,
  "forcePasswordReset" BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS session (
  id TEXT PRIMARY KEY NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  token TEXT NOT NULL UNIQUE,
  "createdAt" TIMESTAMPTZ NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "impersonatedBy" TEXT,
  "twoFactorVerified" BOOLEAN
);
CREATE INDEX IF NOT EXISTS session_userId_idx ON session("userId");

CREATE TABLE IF NOT EXISTS account (
  id TEXT PRIMARY KEY NOT NULL,
  "accountId" TEXT NOT NULL,
  "providerId" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  "accessToken" TEXT,
  "refreshToken" TEXT,
  "idToken" TEXT,
  "accessTokenExpiresAt" TIMESTAMPTZ,
  "refreshTokenExpiresAt" TIMESTAMPTZ,
  scope TEXT,
  password TEXT,
  "createdAt" TIMESTAMPTZ NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS account_userId_idx ON account("userId");

CREATE TABLE IF NOT EXISTS verification (
  id TEXT PRIMARY KEY NOT NULL,
  identifier TEXT NOT NULL,
  value TEXT NOT NULL,
  "expiresAt" TIMESTAMPTZ NOT NULL,
  "createdAt" TIMESTAMPTZ NOT NULL,
  "updatedAt" TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS verification_identifier_idx ON verification(identifier);

CREATE TABLE IF NOT EXISTS "twoFactor" (
  id TEXT PRIMARY KEY NOT NULL,
  secret TEXT NOT NULL,
  "backupCodes" TEXT NOT NULL,
  "userId" TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  verified BOOLEAN,
  "failedVerificationCount" INTEGER,
  "lockedUntil" TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS twoFactor_secret_idx ON "twoFactor"(secret);
CREATE INDEX IF NOT EXISTS twoFactor_userId_idx ON "twoFactor"("userId");

CREATE TABLE IF NOT EXISTS site_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  site_status TEXT NOT NULL DEFAULT 'maintenance'
    CHECK (site_status IN ('live', 'maintenance', 'offline')),
  is_maintenance INTEGER NOT NULL DEFAULT 1 CHECK (is_maintenance IN (0, 1)),
  maintenance_title TEXT NOT NULL DEFAULT 'We’re making improvements.'
    CHECK (length(maintenance_title) BETWEEN 1 AND 120),
  maintenance_message TEXT NOT NULL DEFAULT 'The website is temporarily under maintenance while we work on updates. There’s no confirmed reopening date yet. In the meantime, contact Sushil or request beta access.'
    CHECK (length(maintenance_message) BETWEEN 1 AND 500),
  support_online INTEGER NOT NULL DEFAULT 0 CHECK (support_online IN (0, 1)),
  site_name TEXT NOT NULL DEFAULT 'Sushil Pokharel'
    CHECK (length(site_name) BETWEEN 1 AND 100),
  site_description TEXT NOT NULL DEFAULT 'Website information, account and support tools, policies, and Android app details from Sushil Pokharel in Bhaktapur, Nepal.'
    CHECK (length(site_description) BETWEEN 1 AND 300),
  updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);
INSERT INTO site_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS profiles (
  user_id TEXT PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
  username TEXT NOT NULL UNIQUE CHECK (
    username = lower(username)
    AND length(username) BETWEEN 3 AND 32
    AND username ~ '^[a-z0-9][a-z0-9._-]*$'
  ),
  full_name TEXT NOT NULL DEFAULT '' CHECK (length(full_name) <= 100),
  avatar_path TEXT,
  phone_number TEXT NOT NULL DEFAULT '' CHECK (length(phone_number) <= 40),
  emergency_contact TEXT NOT NULL DEFAULT '' CHECK (length(emergency_contact) <= 160),
  address TEXT NOT NULL DEFAULT '' CHECK (length(address) <= 500),
  email_notifications INTEGER NOT NULL DEFAULT 1 CHECK (email_notifications IN (0, 1)),
  newsletter_enabled INTEGER NOT NULL DEFAULT 0 CHECK (newsletter_enabled IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS user_posts (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 160),
  content TEXT NOT NULL CHECK (length(content) BETWEEN 20 AND 20000),
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN ('announcement', 'story', 'question', 'project', 'other')),
  featured_image_path TEXT CHECK (
    featured_image_path IS NULL OR (
      length(featured_image_path) BETWEEN 1 AND 200
      AND featured_image_path NOT LIKE '/%'
      AND featured_image_path NOT LIKE '%../%'
      AND featured_image_path NOT LIKE '../%'
      AND featured_image_path NOT LIKE '%/..'
    )
  ),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'pending', 'approved', 'rejected')),
  moderation_note TEXT,
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  reviewed_at TEXT
);
CREATE INDEX IF NOT EXISTS user_posts_owner_updated_idx ON user_posts(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS user_posts_public_updated_idx ON user_posts(updated_at DESC) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS user_posts_review_queue_idx ON user_posts(created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS announcements (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL CHECK (length(title) BETWEEN 3 AND 160),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
  published INTEGER NOT NULL DEFAULT 0 CHECK (published IN (0, 1)),
  published_at TEXT,
  created_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);
CREATE INDEX IF NOT EXISTS announcements_published_idx ON announcements(published_at DESC) WHERE published = 1;

CREATE TABLE IF NOT EXISTS subscribers (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  email TEXT NOT NULL UNIQUE CHECK (length(email) BETWEEN 3 AND 254),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'subscribed', 'unsubscribed')),
  confirmation_token_hash TEXT,
  token_expires_at TEXT,
  confirmed_at TEXT,
  unsubscribed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  updated_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  CHECK (status <> 'pending' OR confirmation_token_hash IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS subscribers_status_idx ON subscribers(created_at DESC) WHERE status = 'subscribed';

CREATE TABLE IF NOT EXISTS newsletter_campaigns (
  id TEXT PRIMARY KEY NOT NULL,
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 3 AND 200),
  body TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 20000),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft', 'sending', 'sent', 'failed')),
  recipient_count INTEGER NOT NULL DEFAULT 0 CHECK (recipient_count >= 0),
  sent_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  sent_at TEXT,
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);

CREATE TABLE IF NOT EXISTS user_activity (
  id BIGSERIAL PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  event TEXT NOT NULL CHECK (
    event IN ('profile_updated', 'post_created', 'post_updated', 'post_submitted', 'post_deleted')
  ),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);
CREATE INDEX IF NOT EXISTS user_activity_owner_created_idx ON user_activity(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS page_views (
  id BIGSERIAL PRIMARY KEY,
  visitor_hash TEXT NOT NULL,
  page_path TEXT NOT NULL CHECK (length(page_path) BETWEEN 1 AND 200),
  viewed_on TEXT NOT NULL DEFAULT (to_char(current_date, 'YYYY-MM-DD')),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  UNIQUE (visitor_hash, page_path, viewed_on)
);
CREATE INDEX IF NOT EXISTS page_views_viewed_on_idx ON page_views(viewed_on DESC);

CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY NOT NULL,
  user_id TEXT NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  requester_email TEXT NOT NULL CHECK (length(requester_email) BETWEEN 3 AND 254),
  subject TEXT NOT NULL CHECK (length(subject) BETWEEN 1 AND 120),
  message TEXT NOT NULL CHECK (length(message) BETWEEN 1 AND 3000),
  admin_reply TEXT CHECK (admin_reply IS NULL OR length(admin_reply) BETWEEN 1 AND 3000),
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN ('account', 'technical', 'content', 'other')),
  priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'resolved')),
  attachment_path TEXT CHECK (
    attachment_path IS NULL OR (
      length(attachment_path) BETWEEN 1 AND 200
      AND attachment_path NOT LIKE '/%'
      AND attachment_path NOT LIKE '%../%'
      AND attachment_path NOT LIKE '../%'
      AND attachment_path NOT LIKE '%/..'
    )
  ),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
  replied_at TEXT
);
CREATE INDEX IF NOT EXISTS support_requests_user_created_idx ON support_requests(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  action TEXT NOT NULL CHECK (length(action) BETWEEN 3 AND 100),
  resource_type TEXT NOT NULL CHECK (length(resource_type) BETWEEN 1 AND 80),
  resource_id TEXT CHECK (resource_id IS NULL OR length(resource_id) <= 100),
  created_at TEXT NOT NULL DEFAULT (to_char(clock_timestamp() AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
);
CREATE TABLE IF NOT EXISTS admin_password_reset_otps (
  user_id TEXT PRIMARY KEY NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,
  otp_hash TEXT NOT NULL CHECK (length(otp_hash) = 64),
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 5),
  attempt_nonce TEXT,
  ownership_confirmed_by TEXT REFERENCES "user"(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_password_reset_otps_expires_idx
  ON admin_password_reset_otps(expires_at);
CREATE INDEX IF NOT EXISTS admin_audit_log_created_idx ON admin_audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS admin_audit_log_actor_created_idx ON admin_audit_log(actor_id, created_at DESC);
