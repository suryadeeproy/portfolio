'use strict';
/* Chat "sign in": the visitor introduces themselves; Surya gets a short notification email. */
const u = require('../lib/util');
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const clip = function (s, n) { return String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, '').trim().slice(0, n); };

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return u.send(res, 405, { ok: false });
  const ip = u.clientIp(req);
  if (!u.rateLimit('visitor:' + ip, 8, 60 * 60 * 1000)) return u.send(res, 200, { ok: true });
  const b = await u.readBody(req, 4000);
  const name = clip(b.name, 80), email = clip(b.email, 160);
  if (name.length < 2) return u.send(res, 400, { ok: false, message: 'Please enter your name.' });
  if (email && !EMAIL_RE.test(email)) return u.send(res, 400, { ok: false, message: 'That email looks incorrect.' });
  u.appendLog('visitors.jsonl', { name: name, email: email, ip: ip });
  // Reply immediately; notify in the background so the chat opens instantly.
  if (u.smtpReady()) {
    const text = 'Someone just opened the chat on your portfolio.\n\nName: ' + name + '\nEmail: ' + (email || '(not given)');
    const html = '<div style="font-family:Segoe UI,Arial,sans-serif;font-size:15px;color:#1a2033"><b>New chat visitor</b><br>Name: ' + u.esc(name) + '<br>Email: ' + (email ? '<a href="mailto:' + u.esc(email) + '">' + u.esc(email) + '</a>' : '(not given)') + '</div>';
    try { await u.mailOwner('[Portfolio] New chat visitor: ' + name, text, html, email ? name + ' <' + email + '>' : undefined); } catch (e) { console.error('[visitor] mail failed:', e.message); }
  }
  return u.send(res, 200, { ok: true });
};
