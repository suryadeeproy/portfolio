'use strict';
const fs = require('fs');
const path = require('path');
const smtp = require('./smtp');

const profile = require('../public/data/profile.json');

/* ---- env / config ---- */
function cfg() {
  const e = process.env;
  return {
    mailTo: e.MAIL_TO || profile.email,
    smtp: {
      host: e.SMTP_HOST || 'smtp.gmail.com',
      port: Number(e.SMTP_PORT) || 465,
      secure: e.SMTP_SECURE ? e.SMTP_SECURE === 'true' : undefined,   // default: implicit TLS on 465, STARTTLS otherwise
      user: e.SMTP_USER || '',
      pass: e.SMTP_PASS || '',
      from: e.MAIL_FROM || e.SMTP_USER || '',
      rejectUnauthorized: e.SMTP_INSECURE_TLS !== '1'
    },
    llm: {
      key: e.LLM_API_KEY || '',
      base: (e.LLM_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, ''),
      model: e.LLM_MODEL || ''
    }
  };
}
function smtpReady() { const c = cfg().smtp; return !!(c.user && c.pass && c.from); }
function llmReady() { const c = cfg().llm; return !!(c.key && c.model); }

/* ---- html escaping ---- */
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

/* ---- tiny in-memory rate limiter (per server instance) ---- */
const buckets = new Map();
function rateLimit(key, max, windowMs) {
  const now = Date.now();
  const b = (buckets.get(key) || []).filter(function (t) { return now - t < windowMs; });
  if (b.length >= max) { buckets.set(key, b); return false; }
  b.push(now); buckets.set(key, b);
  if (buckets.size > 5000) { for (const k of buckets.keys()) { if (!buckets.get(k).length) buckets.delete(k); } }
  return true;
}
function clientIp(req) {
  const xf = req.headers['x-forwarded-for'];
  return (xf ? String(xf).split(',')[0].trim() : (req.socket && req.socket.remoteAddress)) || 'unknown';
}

/* ---- body parsing (works with Vercel's pre-parsed body and with server.js) ---- */
async function readBody(req, limit) {
  limit = limit || 20000;
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) return req.body;
    try { return JSON.parse(Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body)); } catch (e) { return {}; }
  }
  return new Promise(function (resolve) {
    let data = '', size = 0;
    req.on('data', function (c) { size += c.length; if (size > limit) { req.destroy(); resolve({}); } else data += c; });
    req.on('end', function () { try { resolve(JSON.parse(data || '{}')); } catch (e) { resolve({}); } });
    req.on('error', function () { resolve({}); });
  });
}

function send(res, status, obj) {
  if (typeof res.status === 'function' && typeof res.json === 'function') return res.status(status).json(obj);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(obj));
}

/* ---- persistence (best effort; read-only on serverless hosts) ---- */
function appendLog(file, obj) {
  try {
    const dir = path.join(process.cwd(), 'data');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(path.join(dir, file), JSON.stringify(Object.assign({ at: new Date().toISOString() }, obj)) + '\n');
    return true;
  } catch (e) { return false; }
}

async function mailOwner(subject, text, html, replyTo) {
  const c = cfg();
  return smtp.sendMail({
    host: c.smtp.host, port: c.smtp.port, secure: c.smtp.secure, user: c.smtp.user, pass: c.smtp.pass,
    from: c.smtp.from, fromName: 'Portfolio · ' + profile.shortName, to: c.mailTo,
    replyTo: replyTo, subject: subject, text: text, html: html,
    rejectUnauthorized: c.smtp.rejectUnauthorized
  });
}

module.exports = { cfg: cfg, smtpReady: smtpReady, llmReady: llmReady, esc: esc, rateLimit: rateLimit, clientIp: clientIp, readBody: readBody, send: send, appendLog: appendLog, mailOwner: mailOwner, profile: profile };
