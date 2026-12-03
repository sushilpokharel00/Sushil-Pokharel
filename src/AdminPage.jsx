import React, { useEffect, useState } from 'react';
import { apiRequest } from './lib/api.js';
import { authClient, isSuperAdmin } from './lib/auth-client.js';
import { sitePath } from './site-path.js';
import AdminPlatformPanel from './AdminPlatformPanel.jsx';

const defaultSettings = {
  site_status: 'maintenance',
  is_maintenance: true,
  maintenance_title: 'We’re making improvements.',
  maintenance_message: 'The website is temporarily under maintenance while we work on updates. There’s no confirmed reopening date yet. In the meantime, contact Sushil or request beta access.',
  support_online: false,
  site_name: 'Sushil Pokharel',
  site_description: 'Website information, account and support tools, policies, and Android app details from Sushil Pokharel in Bhaktapur, Nepal.',
};

export default function AdminPage() {
  const [access, setAccess] = useState('checking');
  const [settings, setSettings] = useState(defaultSettings);
  const [requests, setRequests] = useState([]);
  const [replyDrafts, setReplyDrafts] = useState({});
  const [statusDrafts, setStatusDrafts] = useState({});
  const [requestsLoading, setRequestsLoading] = useState(false);
  const [replyingTo, setReplyingTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [resetOtpBusy, setResetOtpBusy] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [resetOtp, setResetOtp] = useState('');
  const [resetOtpExpiresAt, setResetOtpExpiresAt] = useState('');
  const [confirmedResetOwnership, setConfirmedResetOwnership] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    document.title = 'Admin dashboard | Sushil Pokharel';
    document.querySelector('meta[name="description"]')?.setAttribute(
      'content',
      'Manage site status, users, posts, announcements, support, and newsletter campaigns.',
    );
  }, []);

  async function loadSupportRequests() {
    setRequestsLoading(true);
    try {
      const { requests: data } = await apiRequest('/api/admin/support');
      setRequests(data);
      setStatusDrafts(Object.fromEntries(data.map((request) => [request.id, request.status])));
    } finally {
      setRequestsLoading(false);
    }
  }

  useEffect(() => {
    let isMounted = true;

    async function loadAdminSettings() {
      const { data: session } = await authClient.getSession();
      if (!session?.user) {
        if (isMounted) setAccess('signed-out');
        return;
      }

      const user = session.user;
      if (!isSuperAdmin(user)) {
        if (isMounted) setAccess('forbidden');
        return;
      }

      if (!user.twoFactorEnabled) {
        if (isMounted) setAccess('mfa-required');
        return;
      }

      const data = await apiRequest('/api/settings');
      await loadSupportRequests();

      if (isMounted) {
        setSettings(data);
        setAccess('ready');
      }
    }

    loadAdminSettings().catch((error) => {
      if (isMounted) {
        setAccess('error');
        setNotice({ kind: 'error', text: error.message || 'Could not load site settings.' });
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSave(event) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);

    try {
      const data = await apiRequest('/api/admin/settings', {
        method: 'PUT',
        body: {
          site_status: settings.site_status,
          maintenance_title: settings.maintenance_title.trim(),
          maintenance_message: settings.maintenance_message.trim(),
          support_online: settings.support_online,
          site_name: settings.site_name.trim(),
          site_description: settings.site_description.trim(),
        },
      });
      setSettings(data);
      setNotice({ kind: 'success', text: 'Your website status and message are saved.' });
    } catch (error) {
      setNotice({ kind: 'error', text: error.message || 'Could not save site settings.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleReply(event, request) {
    event.preventDefault();
    const reply = (replyDrafts[request.id] ?? '').trim();
    if (!reply) {
      setNotice({ kind: 'error', text: 'Enter a reply before sending it.' });
      return;
    }

    setReplyingTo(request.id);
    setNotice(null);
    try {
      const data = await apiRequest(`/api/admin/support/${request.id}`, {
        method: 'PATCH',
        body: {
          admin_reply: reply,
          status: statusDrafts[request.id] ?? request.status,
        },
      });

      setRequests((current) => current.map((item) => (
        item.id === data.id ? { ...item, ...data } : item
      )));
      setReplyDrafts((current) => ({ ...current, [request.id]: '' }));
      setNotice({ kind: 'success', text: 'Your reply has been sent and is visible in the user’s support inbox.' });
    } catch (error) {
      setNotice({ kind: 'error', text: error.message || 'Could not send your reply.' });
    } finally {
      setReplyingTo('');
    }
  }

  async function handleGenerateResetOtp(event) {
    event.preventDefault();
    setResetOtp('');
    setResetOtpExpiresAt('');
    setResetOtpBusy(true);
    setNotice(null);
    try {
      const result = await apiRequest('/api/admin/password-reset/otp', {
        method: 'POST',
        body: {
          email: resetEmail.trim(),
          confirmedOwnership: confirmedResetOwnership,
        },
      });
      setResetEmail(result.email);
      setResetOtp(result.otp);
      setResetOtpExpiresAt(result.expiresAt);
      setConfirmedResetOwnership(false);
      setNotice({ kind: 'success', text: 'A one-time recovery code was generated. Give it only to the account owner through the trusted channel you verified.' });
    } catch (error) {
      setNotice({ kind: 'error', text: error.message || 'Could not generate an account recovery code.' });
    } finally {
      setResetOtpBusy(false);
    }
  }

  let content;
  if (access === 'checking') {
    content = null;
  } else if (access === 'unconfigured') {
    content = (
      <>
        <h1>Admin access is not configured</h1>
        <p className="auth-description">Configure the Cloudflare API Worker and apply the D1 schema before using the admin dashboard.</p>
      </>
    );
  } else if (access === 'signed-out') {
    content = (
      <>
        <h1>Sign in required</h1>
        <p className="auth-description">Sign in with your administrator account and authenticator to continue.</p>
        <a className="auth-submit admin-inline-link" href={sitePath('/admin/login')}>Go to administrator sign in</a>
      </>
    );
  } else if (access === 'forbidden') {
    content = (
      <>
        <h1>Administrator access required</h1>
        <p className="auth-description">This account is not a Super Admin. Only an account granted the administrator role can manage the website.</p>
        <a className="auth-submit admin-inline-link" href={sitePath('/account/security')}>Go to account security</a>
      </>
    );
  } else if (access === 'mfa-required') {
    content = (
      <>
        <h1>Authenticator verification required</h1>
        <p className="auth-description">Admin actions require a verified authenticator and a fresh two-factor sign-in. Enable MFA or sign in again through your account page.</p>
        <a className="auth-submit admin-inline-link" href={sitePath('/admin/login')}>Verify administrator sign in</a>
      </>
    );
  } else if (access === 'ready') {
    const siteModes = [
      { value: 'live', label: 'Live', detail: 'Public pages are available.' },
      { value: 'maintenance', label: 'Maintenance', detail: 'Public visitors see the maintenance screen.' },
      { value: 'offline', label: 'Offline', detail: 'Public access is paused for an emergency.' },
    ];
    content = (
      <div className="admin-console-layout">
        <nav className="admin-console-nav" aria-label="Administrator sections">
          <a className="admin-console-brand" href={sitePath('/')} aria-label="Sushil Pokharel admin console">
            <span className="admin-console-brand-mark" aria-hidden="true">SP</span>
            <span><strong>Sushil Pokharel</strong><small>ADMIN CONSOLE</small></span>
          </a>
          <span className="admin-console-nav-label">WORKSPACE</span>
          <a href="#admin-platform-title">Platform overview</a>
          <a href="#admin-password-recovery-title">Account recovery</a>
          <a href="#admin-site-mode-title">Website controls</a>
          <a href="#admin-support-title">Support inbox</a>
          <span className="admin-console-nav-label">MANAGEMENT</span>
          <a href="#admin-user-management-title">User accounts</a>
          <a href="#admin-post-review-title">Post moderation</a>
          <a href="#admin-announcements-title">Announcements</a>
          <a href="#admin-audit-title">Security log</a>
          <a className="admin-console-nav-exit" href={sitePath('/')}>View public website <span aria-hidden="true">↗</span></a>
        </nav>
        <div className="admin-console-content">
          <header className="admin-console-heading">
            <div>
              <span className="auth-eyebrow">ADMINISTRATOR WORKSPACE</span>
              <h1>Control center</h1>
              <p>Manage your website, community, and support from one secure place.</p>
            </div>
            <div className="admin-console-heading-actions">
              <span className="admin-console-security"><i aria-hidden="true" /> MFA protected</span>
              <span className={`admin-console-site-status admin-console-site-status-${settings.site_status}`}>
                <i aria-hidden="true" />
                {settings.site_status === 'live' ? 'Site is live' : settings.site_status === 'offline' ? 'Site is offline' : 'Maintenance mode'}
              </span>
            </div>
          </header>
          <AdminPlatformPanel />
          <section className="admin-site-settings" aria-labelledby="admin-password-recovery-title">
            <div className="admin-section-heading">
              <div>
                <span className="auth-eyebrow">ACCOUNT SECURITY</span>
                <h2 id="admin-password-recovery-title">Admin-assisted account recovery</h2>
                <p className="auth-description">Only generate a code after independently confirming the person owns the account through a trusted, previously established channel. This action requires an authenticator sign-in within the last 15 minutes. Issuing a code confirms ownership and will verify the email when the reset succeeds. Codes expire in 10 minutes, allow at most five attempts, and can be used once.</p>
              </div>
            </div>
            <form className="auth-form" onSubmit={handleGenerateResetOtp}>
              <div className="auth-field">
                <label htmlFor="admin-reset-email">Account email address</label>
                <input
                  id="admin-reset-email"
                  type="email"
                  autoComplete="email"
                  value={resetEmail}
                  onChange={(event) => setResetEmail(event.target.value)}
                  maxLength={254}
                  required
                />
              </div>
              <label className="admin-checkbox">
                <input
                  type="checkbox"
                  checked={confirmedResetOwnership}
                  onChange={(event) => setConfirmedResetOwnership(event.target.checked)}
                  required
                />
                <span>I independently confirmed this person owns the account through a trusted channel.</span>
              </label>
              <button className="auth-submit" type="submit" disabled={resetOtpBusy || !confirmedResetOwnership}>
                {resetOtpBusy ? 'Generating code…' : 'Generate one-time recovery code'}
              </button>
            </form>
            {resetOtp && (
              <p className="auth-notice info" role="status">
                Recovery code for <strong>{resetEmail}</strong>: <strong>{resetOtp}</strong>
                {resetOtpExpiresAt && <> · Expires {new Date(resetOtpExpiresAt).toLocaleString()}</>}
              </p>
            )}
          </section>
          <section className="admin-site-settings" aria-labelledby="admin-site-mode-title">
            <div className="admin-section-heading">
              <div>
                <span className="auth-eyebrow">WEBSITE CONTROLS</span>
                <h2 id="admin-site-mode-title">Website status</h2>
                <p className="auth-description">Edit the public home-page status and search metadata. AdSense scripts and the custom domain remain controlled by reviewed deployment files.</p>
              </div>
            </div>
            <form className="auth-form" onSubmit={handleSave}>
              <fieldset className="site-mode-picker">
                <legend>Public website mode</legend>
                <div className="site-mode-options">
                  {siteModes.map((mode) => (
                    <label className={`site-mode-option site-mode-${mode.value}`} key={mode.value}>
                      <input
                        type="radio"
                        name="site-status"
                        value={mode.value}
                        checked={settings.site_status === mode.value}
                        onChange={() => setSettings((current) => ({
                          ...current,
                          site_status: mode.value,
                          is_maintenance: mode.value === 'maintenance',
                        }))}
                      />
                      <span className="site-mode-indicator" aria-hidden="true" />
                      <span className="site-mode-copy"><strong>{mode.label}</strong><small>{mode.detail}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className="admin-checkbox">
                <input
                  type="checkbox"
                  checked={settings.support_online}
                  onChange={(event) => setSettings((current) => ({ ...current, support_online: event.target.checked }))}
                />
                <span>Support team is online and available</span>
              </label>
              <div className="auth-field">
                <label htmlFor="admin-site-name">Homepage/site name</label>
                <input
                  id="admin-site-name"
                  value={settings.site_name}
                  onChange={(event) => setSettings((current) => ({ ...current, site_name: event.target.value }))}
                  maxLength={100}
                  required
                />
              </div>
              <div className="auth-field">
                <label htmlFor="admin-site-description">Homepage meta description</label>
                <textarea
                  id="admin-site-description"
                  value={settings.site_description}
                  onChange={(event) => setSettings((current) => ({ ...current, site_description: event.target.value }))}
                  maxLength={300}
                  rows={3}
                  required
                />
              </div>
              <div className="auth-field">
                <label htmlFor="admin-maintenance-title">Home-page heading</label>
                <input
                  id="admin-maintenance-title"
                  value={settings.maintenance_title}
                  onChange={(event) => setSettings((current) => ({ ...current, maintenance_title: event.target.value }))}
                  maxLength={120}
                  required
                />
              </div>
              <div className="auth-field">
                <label htmlFor="admin-maintenance-message">Home-page message</label>
                <textarea
                  id="admin-maintenance-message"
                  value={settings.maintenance_message}
                  onChange={(event) => setSettings((current) => ({ ...current, maintenance_message: event.target.value }))}
                  maxLength={500}
                  rows={5}
                  required
                />
              </div>
              <button className="auth-submit" type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save website status'}
              </button>
            </form>
            {settings.updated_at && <p className="admin-updated">Last saved: {new Date(settings.updated_at).toLocaleString()}</p>}
          </section>
        <section className="admin-support-inbox" aria-labelledby="admin-support-title">
          <div className="admin-inbox-heading">
            <div>
              <span className="auth-eyebrow">CUSTOMER SUPPORT</span>
              <h2 id="admin-support-title">Support requests</h2>
            </div>
            <button className="auth-secondary" type="button" onClick={() => loadSupportRequests().catch((error) => setNotice({ kind: 'error', text: error.message || 'Could not refresh support requests.' }))} disabled={requestsLoading}>
              Refresh inbox
            </button>
          </div>
          <p className="auth-description">Review each request and reply here. Replies appear in the requester’s signed-in support inbox. The MCP inbox tools are also available for trusted local administration.</p>
          {requests.length === 0 ? (
            <p className="support-empty">There are no support requests yet.</p>
          ) : (
            <ul className="support-request-list">
              {requests.map((request) => (
                <li className="support-request" key={request.id}>
                  <div className="support-request-heading">
                    <h3>{request.subject}</h3>
                    <span className={`ticket-status ticket-status-${request.status}`}>
                      {request.status === 'in_progress' ? 'In progress' : request.status === 'resolved' ? 'Resolved' : 'Open'}
                    </span>
                  </div>
                  <p className="support-request-email">{request.requester_email}</p>
                  <p className="support-ticket-meta">{request.category} · {request.priority} priority</p>
                  <p className="support-request-message">{request.message}</p>
                  {request.attachment_url && (
                    <a className="support-attachment-link" href={request.attachment_url} target="_blank" rel="noreferrer">
                      View attached file
                    </a>
                  )}
                  {request.admin_reply && (
                    <div className="support-reply">
                      <strong>Latest reply · {request.replied_at ? new Date(request.replied_at).toLocaleString() : 'sent'}</strong>
                      <p>{request.admin_reply}</p>
                    </div>
                  )}
                  <time dateTime={request.created_at}>{new Date(request.created_at).toLocaleString()}</time>
                  <form className="admin-reply-form" onSubmit={(event) => handleReply(event, request)}>
                    <label htmlFor={`admin-ticket-status-${request.id}`}>Ticket status</label>
                    <select
                      id={`admin-ticket-status-${request.id}`}
                      value={statusDrafts[request.id] ?? request.status}
                      onChange={(event) => setStatusDrafts((current) => ({ ...current, [request.id]: event.target.value }))}
                    >
                      <option value="open">Open</option>
                      <option value="in_progress">In progress</option>
                      <option value="resolved">Resolved</option>
                    </select>
                    <label htmlFor={`admin-reply-${request.id}`}>
                      {request.admin_reply ? 'Update reply' : 'Write a reply'}
                    </label>
                    <textarea
                      id={`admin-reply-${request.id}`}
                      value={replyDrafts[request.id] ?? ''}
                      onChange={(event) => setReplyDrafts((current) => ({ ...current, [request.id]: event.target.value }))}
                      rows={3}
                      maxLength={3000}
                      required
                    />
                    <button className="auth-submit" type="submit" disabled={replyingTo === request.id || !replyDrafts[request.id]?.trim()}>
                      {replyingTo === request.id ? 'Sending reply…' : request.admin_reply ? 'Update and send reply' : 'Send reply'}
                    </button>
                  </form>
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>
      </div>
    );
  } else {
    content = (
      <>
        <h1>Could not check administrator access</h1>
        <p className="auth-description">Try again after confirming that the Cloudflare API Worker is available and the D1 schema has been applied.</p>
      </>
    );
  }

  return (
    <main id="main-content" className="auth-page admin-console-page" tabIndex="-1">
      <section className="auth-card admin-console-card" aria-live="polite">
        {notice && <p className={`auth-notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
        {content}
        <a className="auth-home-link" href={sitePath('/')}>Return to website</a>
      </section>
    </main>
  );
}
