'use strict';
const u = require('../lib/util');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clip = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n); };

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return u.send(res, 405, { ok: false, error: 'method_not_allowed' });
  const ip = u.clientIp(req);
  if (!u.rateLimit('contact:' + ip, 5, 60 * 60 * 1000)) return u.send(res, 429, { ok: false, error: 'rate_limited', message: 'Too many messages from this connection. Please try again later or email me directly.' });

  const b = await u.readBody(req, 20000);
  // Bot traps: hidden field must be empty and the form must have been open for a moment.
  if (b.website) return u.send(res, 200, { ok: true });
  if (b.t && Date.now() - Number(b.t) < 2000) return u.send(res, 200, { ok: true });

  const name = clip(b.name, 100), email = clip(b.email, 160), subject = clip(b.subject, 120) || 'General inquiry', message = clip(b.message, 4000);
  if (name.length < 2) return u.send(res, 400, { ok: false, error: 'invalid', field: 'name', message: 'Please enter your name.' });
  if (!EMAIL_RE.test(email)) return u.send(res, 400, { ok: false, error: 'invalid', field: 'email', message: 'Please enter a valid email address.' });
  if (message.length < 10) return u.send(res, 400, { ok: false, error: 'invalid', field: 'message', message: 'Please write a slightly longer message (at least 10 characters).' });

  const saved = u.appendLog('messages.jsonl', { name: name, email: email, subject: subject, message: message, ip: ip });

  if (!u.smtpReady()) {
    console.warn('[contact] SMTP is not configured; message saved locally:', saved);
    return u.send(res, 503, { ok: false, error: 'not_configured', saved: saved, message: 'The mail service is not set up yet.' });
  }

  const subj = '[Portfolio] ' + subject + ' — ' + name;
  const text = 'New message from your portfolio contact form\n\nName: ' + name + '\nEmail: ' + email + '\nSubject: ' + subject + '\n\n' + message + '\n\n(Reply to this email to answer ' + name + ' directly.)';
  const html = '<div style="font-family:Segoe UI,Arial,sans-serif;max-width:620px;margin:auto;border:1px solid #e3e6ee;border-radius:14px;overflow:hidden">' +
    '<div style="background:#0b0f1e;color:#fff;padding:18px 22px"><div style="font-size:12px;letter-spacing:.14em;text-transform:uppercase;color:#7ef3d2">New portfolio inquiry</div><div style="font-size:20px;font-weight:700;margin-top:4px">' + u.esc(subject) + '</div></div>' +
    '<div style="padding:22px;color:#1a2033;font-size:15px;line-height:1.6">' +
    '<p style="margin:0 0 4px"><b>From:</b> ' + u.esc(name) + '</p>' +
    '<p style="margin:0 0 16px"><b>Email:</b> <a href="mailto:' + u.esc(email) + '">' + u.esc(email) + '</a></p>' +
    '<div style="background:#f4f6fb;border-radius:10px;padding:14px 16px;white-space:pre-wrap">' + u.esc(message) + '</div>' +
    '<p style="margin:18px 0 0;font-size:12px;color:#7a8299">Just hit Reply to answer ' + u.esc(name) + ' directly.</p></div></div>';

  try {
    await u.mailOwner(subj, text, html, name.replace(/[<>",]/g, '') + ' <' + email + '>');
    return u.send(res, 200, { ok: true });
  } catch (e) {
    console.error('[contact] send failed:', e.message);
    return u.send(res, 502, { ok: false, error: 'send_failed', saved: saved, message: 'Could not send the email right now.' });
  }
};
