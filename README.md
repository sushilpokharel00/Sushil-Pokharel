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
characters for the Better Auth, newsletter-token, analytics-hash, and MCP
secrets. Keep the local MCP token identical to the Worker secret:

```powershell
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put NEWSLETTER_TOKEN_SECRET
npx wrangler secret put ANALYTICS_HASH_SECRET
npx wrangler secret put MCP_API_TOKEN
npm run worker:deploy
```

`NEWSLETTER_FROM_EMAIL`, `SITE_ORIGIN`, and allowed local origins are regular
Worker configuration in `wrangler.toml`. Configure the `api` custom domain in
Cloudflare DNS if it is not already active. The GitHub Pages build uses
`VITE_API_BASE_URL` and `VITE_AUTH_REDIRECT_URL`; update the Pages workflow
secret if deploying the API at a different Worker origin.

### Existing account and data cutover

`schema.sql` creates the D1 schema; it does not copy data from the old
database. Back up and export the old application data before cutover, then
import records into the corresponding D1 tables with their relationships
preserved. Existing authentication passwords, sessions, and MFA secrets are
not compatible with Better Auth and must not be copied. Imported users must
have `forcePasswordReset = 1`; send password-reset links after their user rows
are imported. Users must re-enroll authenticator MFA. Confirmed admin accounts
must enable MFA before being granted the `admin` role. Historical PostgreSQL
migration files in `legacy-postgres/migrations/` are retained as a reference
for the former schema; they are not used by the Worker or the D1 migration
commands above.

## Production builds and deployment

Build and preview the static site:

```bash
npm run build
npm run preview
```

The GitHub Actions workflow deploys the static site to GitHub Pages and builds
the Android APK on pushes to `main`. Configure
`VITE_API_BASE_URL=https://api.sushilpokharel00.com.np` as a repository
variable or secret if the default in the workflow needs to change. Deploy the
Worker separately with `npm run worker:deploy`.

The generated site is written to `dist/`. The Pages workflow publishes its
generated app shell, assets, fallback `404.html`, and Android download. The
custom site domain is configured using `CNAME`, DNS, and GitHub Pages settings.

## Accounts and administration

Users can register with a username and email, verify their email, sign in,
request a password-reset link, and manage authenticator MFA. Admin routes and
privileged Worker endpoints require a Better Auth `admin` role and enabled
two-factor authentication. There is no hard-coded administrator password.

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
`https://api.sushilpokharel00.com.np/api/mcp/public`; it exposes public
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
