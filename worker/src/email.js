function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);
}

export async function sendEmail(env, { to, subject, body, actionUrl, actionLabel }) {
  if (!env.RESEND_API_KEY || !env.NEWSLETTER_FROM_EMAIL) {
    throw new Error('Transactional email is not configured.');
  }

  const html = `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#24312b"><main style="max-width:560px;margin:32px auto;padding:32px;border:1px solid #e3e9e5;border-radius:12px"><p style="color:#527362;font-weight:bold">SUSHIL POKHAREL</p><h1>${escapeHtml(subject)}</h1><p style="line-height:1.7">${escapeHtml(body)}</p><p><a href="${escapeHtml(actionUrl)}" style="display:inline-block;padding:13px 20px;background:#315648;color:#fff;text-decoration:none;border-radius:7px">${escapeHtml(actionLabel)}</a></p><p style="font-size:12px;color:#78837d">If you did not request this, you can ignore this message.</p></main></body></html>`;
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: env.NEWSLETTER_FROM_EMAIL,
      to: [to],
      subject,
      html,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    console.error('Resend rejected an email.', response.status);
    throw new Error('Email delivery failed. Please try again later.');
  }
}
