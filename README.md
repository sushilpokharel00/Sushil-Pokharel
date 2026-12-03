# Sushil Pokharel — Website

A responsive personal website with account and beta-access features, support,
community posts, newsletter signup, and an Android app. The static website is
hosted on GitHub Pages; authenticated and database operations are served by a
Cloudflare Worker.

## Features

- Responsive home, policy, contact, support, Android app, status, and community
  post pages
- Better Auth username/email accounts, email verification, password reset, and
  authenticator-app MFA
- D1-backed profiles, posts, announcements, support tickets, audit events,
  newsletter subscriptions, and privacy-preserving traffic summaries
- Private R2 uploads for avatars, post images, and support attachments
- MFA-protected admin controls for website status, accounts, content, support,
  and newsletter campaigns
- Resend delivery for account emails and newsletter confirmation/campaigns
- Consent-based analytics and accessible cookie preferences
- Capacitor Android app using the same production website and Worker API

## Technology

- React 18, Vite 6, Capacitor 8
- Cloudflare Workers with Hono
- Cloudflare D1 (SQLite), R2, and Better Auth
- Resend for transactional email
- GitHub Pages for static website hosting

## Local development

Install dependencies and copy the local environment templates:

```powershell
npm ci
Copy-Item .dev.vars.example .dev.vars
Copy-Item .env.example .env
```

In the first terminal, start the API:

```powershell
npm run worker:dev
```

In a second terminal, start the website:

```powershell
npm run dev
```

If PowerShell blocks `npm.ps1` or `npx.ps1`, use `npm.cmd` or `npx.cmd`.

Set local-only values in `.dev.vars`. Set `VITE_API_BASE_URL` to
`http://localhost:8787` in `.env` for the local Worker. The local Worker uses a
separate D1 database; apply the schema to it before testing database features.
The MCP server reads `.env` from the repository root and should be restarted
after configuration changes.

## Cloudflare setup

Install Wrangler through the project's dependencies (`npx wrangler`) and
authenticate with a Cloudflare account. Create the production D1 database:

```powershell
npx wrangler d1 create sushil-pokharel
```

Copy the database UUID printed by Wrangler into `database_id` in
`wrangler.toml`, keeping the binding name `DB`. Create the configured R2
bucket if it does not already exist:

```powershell
npx wrangler r2 bucket create sushil-pokharel-files
```

Apply the schema to local and remote D1. The schema is designed to be
repeatable (`CREATE ... IF NOT EXISTS` and an idempotent initial settings row):

```powershell
npx wrangler d1 execute sushil-pokharel --file=./schema.sql --local
npx wrangler d1 execute sushil-pokharel --file=./schema.sql --remote
```

Set Worker secrets interactively. Use distinct random values of at least 32
characters for the Better Auth, admin-recovery, newsletter-token, analytics-hash,
and MCP secrets. Keep the local MCP token identical to the Worker secret:

```powershell
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put ADMIN_SECRET_KEY
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put NEWSLETTER_TOKEN_SECRET
npx wrangler secret put ANALYTICS_HASH_SECRET
npx wrangler secret put MCP_API_TOKEN
npm run worker:deploy
```

`NEWSLETTER_FROM_EMAIL`, `SITE_ORIGIN`, and allowed local origins are regular
Worker configuration in `wrangler.toml`. The Worker serves the API through both
the `api` custom domain and the main site's `/api/*` route. The main-site route
keeps browser requests working when a network cannot resolve the API subdomain.
Deploy the Worker after changing either route.

## Vercel and Neon migration

The checked-in Vercel adapter is a migration target; it does not switch
production traffic by itself. Production remains on Cloudflare until the Neon
database, private Blob store, domain, and data migration have all been
provisioned and verified.

### Provision the Vercel project and services

1. Import this GitHub repository into Vercel. Keep the project root at the
   repository root. The checked-in `vercel.json` builds the Vite app to `dist/`,
   serves the SPA routes, and routes `/api/*` through one catch-all Vercel
   function backed by the existing Hono router.
2. In the Vercel project, open **Storage** and create a PostgreSQL database from
   the Marketplace (Neon). Vercel Postgres is not available for new projects.
   Connect the database to the project's Production environment and use the
   provider's pooled connection URL as `POSTGRES_URL` (not a public/client-side
   variable). Connect separate Preview/Development databases rather than
   sharing production data.
3. Open the connected Neon project's SQL editor and run
   [`vercel/schema.sql`](./vercel/schema.sql) once. It creates the Better Auth
   tables and application tables, including the initial site-settings row.
4. In Vercel **Storage**, create a **private** Blob store and connect it to the
   Vercel project. When creating the store, enable the option to add a
   read/write token environment variable; short-lived client upload tokens
   require it. The server uses the store's OIDC connection for normal Blob
   operations. Keep the read/write token server-only.
5. Add the custom domain to the Vercel project and use the DNS records shown in
   Vercel. Do not remove the existing Cloudflare deployment until the final
   cutover is approved.

### Environment variables

Set these in Vercel **Settings → Environment Variables**. Keep the Vite
variables public-only; never prefix secrets with `VITE_`.

| Variable | Where | Purpose |
| --- | --- | --- |
| `POSTGRES_URL` | Server only | Neon pooled PostgreSQL connection string |
| `BETTER_AUTH_SECRET` | Server only | Reuse the current Worker secret to preserve Better Auth token compatibility |
| `ADMIN_SECRET_KEY` | Server only | New random secret of at least 32 characters used to HMAC admin recovery codes |
| `RESEND_API_KEY` | Server only | Resend transactional email |
| `NEWSLETTER_FROM_EMAIL` | Server only | Verified sender, e.g. `Sushil Pokharel <newsletter@your-domain>` |
| `NEWSLETTER_TOKEN_SECRET` | Server only | Reuse the current Worker secret so existing newsletter tokens remain verifiable |
| `ANALYTICS_HASH_SECRET` | Server only | Reuse the current Worker secret to keep visitor hashes consistent |
| `MCP_API_TOKEN` | Server only | Reuse the Worker token only if the protected MCP/admin integration is used |
| `SITE_ORIGIN` | Server only | Exact canonical HTTPS origin, with no trailing slash |
| `ALLOWED_ORIGINS` | Server only | Comma-separated trusted browser origins |
| `VITE_API_BASE_URL` | Browser build | The site origin, e.g. `https://your-domain`; do not append `/api` |
| `VITE_AUTH_REDIRECT_URL` | Browser build | The exact canonical HTTPS site origin |
| `VITE_DIRECT_BLOB_UPLOAD` | Browser build | Set to `true` to upload directly to Blob, avoiding Vercel function body-size limits |
| `VITE_ADMIN_CONTACT_NAME` | Browser build | Public contact name shown on account recovery |
| `VITE_ADMIN_CONTACT_PHONE` | Browser build | Public phone/WhatsApp number shown on account recovery |
| `VITE_ADMIN_CONTACT_EMAIL` | Browser build | Public administrator email shown on account recovery |
| `BLOB_STORE_ID` / `VERCEL_OIDC_TOKEN` | Server only | Added by connecting the Blob store; Vercel manages the OIDC token |
| `BLOB_READ_WRITE_TOKEN` | Server only | Used to issue short-lived, user/path-scoped upload tokens and run local migration; never expose to the browser |

[`vercel.env.example`](./vercel.env.example) lists the expected names without
real credentials. For local Vercel development, link the project and run
`vercel env pull .env.local`; keep the resulting file out of Git. Use separate
Preview/Development database and Blob resources and set their own site origins.
Never use production credentials or real user records for routine preview
testing.

### Data and upload migration

Before production migration, provision the schema and isolated Neon/Blob
resources for Vercel Preview. Use synthetic test accounts to verify
registration, verification email, admin-assisted recovery, MFA,
authorization, uploads, and private file access. Do not copy production records
to Preview.

After Preview passes, make sure the production Neon database is empty apart
from the one default `site_settings` row. Authenticate Wrangler to the current
Cloudflare account, and put the current site in maintenance mode. Change
`MIGRATION_FREEZE` in `wrangler.toml` to `true` and deploy the Worker. This
blocks account changes, sign-in, and API writes while the paginated export
runs. Then set local `.env.local` values to the **production** `POSTGRES_URL`
and Blob token and run `npm run migrate:vercel`. It reads D1 records through
Wrangler, copies referenced R2 uploads to the private Blob store, and imports
the Better Auth and application tables into Neon. Password hashes, accounts,
MFA records, and verification records are preserved. Existing sessions are
deliberately not imported, so every user must sign in again after cutover. The
command refuses to overwrite a populated target and prints table/file counts
only; downloaded upload files are kept in a temporary directory and removed
when it finishes.

If the migration fails, leave the old site frozen, check the error, and
correct the missing resource/configuration before retrying. A failed database
import rolls back; already uploaded Blob objects can be safely overwritten by
a retry. Do not enable traffic on a partially migrated target.
After a successful migration, make the production domain point to Vercel and
keep the old Worker frozen while checking the live deployment, including
sign-in with an existing verified account, MFA, admin-assisted account
recovery, support requests, uploads, and account deletion. Only mark the site
live after the smoke tests pass. If
aborting before cutover, change `MIGRATION_FREEZE` back to `false` and redeploy
the Worker. Do not roll back to Cloudflare after accepting new writes unless
those writes are also synchronized back.

The migration command requires Cloudflare access and an empty Neon destination;
it has not been run against production. The production Vercel project,
database, Blob store, secrets, and domain must be configured by an account
owner. Email confirmation also depends on the Resend sender domain being
verified and its exact DNS records being published; hosting migration alone
does not repair the current Resend delivery failure.

### Existing account and data cutover

`schema.sql` creates the Cloudflare D1 schema and does not migrate existing
records. The Vercel migration procedure above is specifically for the current
D1 database and preserves Better Auth password hashes, accounts, and MFA
records while intentionally invalidating sessions. Historical PostgreSQL
migration files in `legacy-postgres/migrations/` describe a former schema and
are not used by either the current Worker or the Vercel migration.

## Production builds and deployment

Build and preview the static site:

```bash
npm run build
npm run preview
```

The GitHub Actions workflow deploys the static site to GitHub Pages and builds
the Android APK on pushes to `main`. The Pages build points browser API requests
to the main site origin; deploy the Worker separately with
`npm run worker:deploy` so its `/api/*` route is active.

The generated site is written to `dist/`. The Pages workflow publishes its
generated app shell, assets, fallback `404.html`, and Android download. The
custom site domain is configured using `CNAME`, DNS, and GitHub Pages settings.

## Accounts and administration

Users can register with a username and email, verify their email, sign in,
and manage authenticator MFA. Signup does not auto-verify email. Password-reset
links are disabled; account recovery uses a one-time code generated in the MFA-
protected admin dashboard. The admin must independently confirm account
ownership through a trusted channel before issuing a code. Codes are HMAC-
protected in the database, expire after 10 minutes, allow at most five attempts,
are single-use, revoke existing sessions, and are audited. Code generation
requires an authenticator sign-in within the last 15 minutes and after MFA
enrollment. A successful reset
marks the email verified only because the administrator explicitly attested to
ownership. Admin routes and privileged Worker endpoints require a Better Auth
`admin` role and enabled two-factor authentication.

Set `ADMIN_SECRET_KEY` to a new random value of at least 32 characters in
Cloudflare Worker secrets or Vercel server environment variables. Set
`VITE_ADMIN_CONTACT_NAME`, `VITE_ADMIN_CONTACT_PHONE`, and
`VITE_ADMIN_CONTACT_EMAIL` as public build variables. For GitHub Pages, add
these as repository Actions variables (`ADMIN_CONTACT_NAME`,
`ADMIN_CONTACT_PHONE`, and `ADMIN_CONTACT_EMAIL`); they are embedded in the
public site bundle and must not contain secrets. Reapply
[`schema.sql`](./schema.sql) to D1, or run [`vercel/schema.sql`](./vercel/schema.sql)
on Neon, before deploying the recovery endpoints.

To grant administrator access, first create and verify an account, then enroll
and verify TOTP MFA. Configure `MCP_API_URL` and `MCP_API_TOKEN` in `.env` and
run the local MCP server's `grant_site_admin` tool, repeating the exact account
email in both confirmation fields. Alternatively, set `SUPER_ADMIN_EMAIL` and
run `npm run seed:super-admin`. The seeder only promotes an existing
email-verified, MFA-enabled account; it does not create an account or change a
password.

The app and Android client use the Worker API for all database and file
operations. Since D1 does not provide row-level security, the Worker verifies
the signed-in user's ownership and administrator permissions for each
protected operation.

## MCP tools

The repository includes a local stdio MCP server for trusted administration
and a separate public, read-only MCP endpoint hosted by the Worker. Set
`MCP_API_URL` and `MCP_API_TOKEN` in the ignored local `.env` before using
privileged tools. Never expose the token in Vite variables or GitHub Actions.

Local tools include:

- `check_github_pages_routes` — check the website and client-side routes
- `check_d1_database` — check Worker access to D1 and R2
- `get_site_settings` and `update_site_settings`
- `list_support_requests` and `reply_to_support_request`
- `grant_site_admin` — promote an existing verified MFA account

The public MCP endpoint is
`https://sushilpokharel00.com.np/api/mcp/public`; it exposes public
website information only.

## Android

The Capacitor app loads `https://sushilpokharel00.com.np/` and shares the
website's account and Worker services. Install Android Studio with JDK 21 and
Android SDK platform 36, then sync the app:

```bash
npm ci
npm run android:sync
```

Open `android/` in Android Studio or build a debug APK on Windows:

```powershell
cd android
.\gradlew.bat assembleDebug
```

The APK is written to
`android/app/build/outputs/apk/debug/app-debug.apk`. Google Play publishing
requires a signed release bundle. Never commit signing keys or passwords.

## Validation

```bash
npm test
npm run build
npm run worker:deploy -- --dry-run
```

Review the Terms & Conditions with a qualified legal professional before
relying on them as legal advice.
