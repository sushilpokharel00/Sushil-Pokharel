import React, { useEffect, useState } from 'react';
import { sitePath } from './site-path.js';
import { apiRequest, uploadFile } from './lib/api.js';
import { authClient } from './lib/auth-client.js';

function setPageMetadata(title, description) {
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
}

export default function SupportPage() {
  const [state, setState] = useState('loading');
  const [requests, setRequests] = useState([]);
  const [selectedAttachment, setSelectedAttachment] = useState(null);
  const [supportOnline, setSupportOnline] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    setPageMetadata('Support | Sushil Pokharel', 'Contact the support team and follow replies to your requests.');
    let isMounted = true;

    async function loadSupport() {
      const { data: session } = await authClient.getSession();
      if (!session?.user) {
        setState('signed-out');
        return;
      }
      const result = await apiRequest('/api/support');

      if (isMounted) {
        setRequests(result.requests);
        setSupportOnline(result.supportOnline);
        setState('ready');
      }
    }

    loadSupport().catch((error) => {
      if (isMounted) {
        setState(error.status === 401 ? 'signed-out' : 'error');
        setNotice({ kind: 'error', text: error.message || 'Could not load support requests.' });
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    const subject = formData.get('subject').toString().trim();
    const message = formData.get('message').toString().trim();
    const category = formData.get('category').toString();
    const priority = formData.get('priority').toString();
    const attachment = formData.get('attachment');
    if (!subject || !message) {
      setNotice({ kind: 'error', text: 'Enter a subject and message before submitting.' });
      return;
    }
    if (!['account', 'technical', 'content', 'other'].includes(category)
      || !['low', 'normal', 'high'].includes(priority)) {
      setNotice({ kind: 'error', text: 'Choose a valid ticket category and priority.' });
      return;
    }
    if (attachment?.size && (
      !['image/jpeg', 'image/png', 'image/webp'].includes(attachment.type)
      || attachment.size > 5 * 1024 * 1024
    )) {
      setNotice({ kind: 'error', text: 'Attach a JPG, PNG, or WebP image smaller than 5 MB.' });
      return;
    }

    setBusy(true);
    setNotice(null);
    let uploadedAttachmentPath = null;
    let requestSaved = false;
    try {
      const { data: session } = await authClient.getSession();
      if (!session?.user) {
        setState('signed-out');
        return;
      }

      if (attachment?.size) {
        const extension = attachment.type === 'image/jpeg' ? 'jpg' : attachment.type.split('/')[1];
        uploadedAttachmentPath = `${session.user.id}/${crypto.randomUUID()}.${extension}`;
        await uploadFile('support-attachments', uploadedAttachmentPath, attachment);
      }

      const { id } = await apiRequest('/api/support', { method: 'POST', body: {
        subject,
        message,
        category,
        priority,
        attachment_path: uploadedAttachmentPath,
      } });
      requestSaved = true;
      const result = await apiRequest('/api/support');
      const requestWithAttachment = result.requests.find((item) => item.id === id);
      if (!requestWithAttachment) throw new Error('Your request was saved but could not be reloaded.');
      setRequests((current) => [requestWithAttachment, ...current]);
      form.reset();
      setSelectedAttachment(null);
      setNotice({ kind: 'success', text: 'Your request has been sent. Replies will appear here.' });
    } catch (error) {
      if (uploadedAttachmentPath && !requestSaved) {
        try {
          await apiRequest('/api/files/support-attachments', {
            method: 'DELETE',
            body: { path: uploadedAttachmentPath },
          });
        } catch (cleanupError) {
          console.error('Could not clean up a support attachment after a failed request.', cleanupError);
        }
      }
      setNotice({
        kind: requestSaved ? 'success' : 'error',
        text: requestSaved
          ? 'Your request was saved, but its attachment preview could not load. Refresh the inbox to view it.'
          : error.message || 'Could not submit your support request.',
      });
    } finally {
      setBusy(false);
    }
  }

  let content;
  if (state === 'loading') {
    content = null;
  } else if (state === 'signed-out') {
    content = (
      <>
        <p className="auth-description">Sign in to send a private support request and see replies from the support team.</p>
        <a className="auth-submit admin-inline-link" href={sitePath('/account')}>Sign in to continue</a>
      </>
    );
  } else if (state === 'error') {
    content = <p className="auth-description">The support inbox could not be loaded. Check that the latest support-request and profile-support migrations have been applied, then try again.</p>;
  } else {
    content = (
      <>
        <div className="support-status">
          <span className={`support-status-dot ${supportOnline ? 'is-online' : ''}`} aria-hidden="true" />
          Support team is {supportOnline ? 'online' : 'offline'}
        </div>
        <p className="auth-description">
          {supportOnline
            ? 'Send us a message. The team is online and will reply as soon as possible.'
            : 'The team is currently away. You can still send a request and read the reply here when it is ready.'}
        </p>
        <form className="auth-form" onSubmit={handleSubmit}>
          <div className="auth-field">
            <label htmlFor="support-category">Category</label>
            <select id="support-category" name="category" defaultValue="other">
              <option value="account">Account</option>
              <option value="technical">Technical issue</option>
              <option value="content">Community content</option>
              <option value="other">Other</option>
            </select>
          </div>
          <div className="auth-field">
            <label htmlFor="support-priority">Priority</label>
            <select id="support-priority" name="priority" defaultValue="normal">
              <option value="low">Low</option>
              <option value="normal">Normal</option>
              <option value="high">High</option>
            </select>
          </div>
          <div className="auth-field">
            <label htmlFor="support-subject">Subject</label>
            <input id="support-subject" name="subject" maxLength={120} minLength={3} required />
          </div>
          <div className="auth-field">
            <label htmlFor="support-message">How can we help?</label>
            <textarea id="support-message" name="message" rows={5} minLength={20} maxLength={3000} required />
          </div>
          <div className="auth-field">
            <label htmlFor="support-attachment">Image attachment <span>Optional · JPG, PNG, or WebP · up to 5 MB</span></label>
            <input
              id="support-attachment"
              name="attachment"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(event) => setSelectedAttachment(event.currentTarget.files?.[0] ?? null)}
              disabled={busy}
            />
            {selectedAttachment && <span className="support-attachment-name">{selectedAttachment.name}</span>}
          </div>
          <button className="auth-submit" type="submit" disabled={busy}>
            {busy ? 'Sending request…' : 'Send support request'}
          </button>
        </form>
        <section className="support-inbox" aria-labelledby="support-inbox-title">
          <h2 id="support-inbox-title">Your requests</h2>
          {requests.length === 0 ? (
            <p className="support-empty">Your submitted requests and replies will appear here.</p>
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
                  <p className="support-ticket-meta">
                    {request.category} · {request.priority} priority · opened {new Date(request.created_at).toLocaleDateString()}
                  </p>
                  <p className="support-request-message">{request.message}</p>
                  {request.attachment_url && (
                    <a className="support-attachment-link" href={request.attachment_url} target="_blank" rel="noreferrer">
                      View attached file
                    </a>
                  )}
                  {request.admin_reply && (
                    <div className="support-reply">
                      <strong>Support team reply</strong>
                      <p>{request.admin_reply}</p>
                    </div>
                  )}
                  <time dateTime={request.created_at}>{new Date(request.created_at).toLocaleString()}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
      </>
    );
  }

  return (
    <main id="main-content" className="auth-page support-page" tabIndex="-1">
      <section className="auth-card support-card" aria-live="polite">
        <span className="auth-eyebrow">SUPPORT</span>
        <h1>How can we help?</h1>
        {notice && <p className={`auth-notice ${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>{notice.text}</p>}
        {content}
        <a className="auth-home-link" href={sitePath('/')}>Return to website</a>
      </section>
    </main>
  );
}
