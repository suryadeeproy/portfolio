/*
 * Minimal dependency-free SMTP client (implicit TLS on 465, or STARTTLS on 587).
 * Enough to send one email through Gmail with an App Password. No packages needed.
 */
'use strict';
const net = require('net');
const tls = require('tls');
const os = require('os');

function b64(s) { return Buffer.from(String(s), 'utf8').toString('base64'); }

function encodeHeader(s) {
  // RFC 2047 for any non-ASCII header value
  return /^[\x20-\x7e]*$/.test(s) ? s : '=?UTF-8?B?' + b64(s) + '?=';
}

function wrap76(s) { return s.replace(/(.{76})/g, '$1\r\n'); }

function buildMessage(o) {
  const boundary = '=_sdr_' + Math.random().toString(36).slice(2) + Date.now().toString(36);
  const lines = [];
  lines.push('From: ' + (o.fromName ? encodeHeader(o.fromName) + ' <' + o.from + '>' : o.from));
  lines.push('To: ' + o.to);
  if (o.replyTo) lines.push('Reply-To: ' + o.replyTo);
  lines.push('Subject: ' + encodeHeader(o.subject));
  lines.push('Date: ' + new Date().toUTCString().replace('GMT', '+0000'));
  lines.push('Message-ID: <' + Date.now().toString(36) + '.' + Math.random().toString(36).slice(2) + '@' + (o.from.split('@')[1] || 'localhost') + '>');
  lines.push('MIME-Version: 1.0');
  if (o.html) {
    lines.push('Content-Type: multipart/alternative; boundary="' + boundary + '"');
    lines.push('');
    lines.push('--' + boundary);
    lines.push('Content-Type: text/plain; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrap76(b64(o.text || '')));
    lines.push('--' + boundary);
    lines.push('Content-Type: text/html; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrap76(b64(o.html)));
    lines.push('--' + boundary + '--');
  } else {
    lines.push('Content-Type: text/plain; charset=UTF-8');
    lines.push('Content-Transfer-Encoding: base64');
    lines.push('');
    lines.push(wrap76(b64(o.text || '')));
  }
  // base64 output has no leading dots, but stay safe anyway (dot-stuffing)
  return lines.join('\r\n').replace(/\r\n\./g, '\r\n..');
}

function makeReader(socket) {
  let buf = '';
  const queue = [];
  const waiters = [];
  let current = [];
  let error = null;
  function flush(r) {
    if (waiters.length) waiters.shift().resolve(r); else queue.push(r);
  }
  socket.on('data', function (d) {
    buf += d.toString('utf8');
    let idx;
    while ((idx = buf.indexOf('\n')) !== -1) {
      const line = buf.slice(0, idx).replace(/\r$/, '');
      buf = buf.slice(idx + 1);
      current.push(line);
      if (/^\d{3}( |$)/.test(line)) {
        flush({ code: parseInt(line.slice(0, 3), 10), text: current.join('\n') });
        current = [];
      }
    }
  });
  function fail(e) { error = e; while (waiters.length) waiters.shift().reject(e); }
  socket.on('error', fail);
  socket.on('close', function () { fail(new Error('SMTP connection closed unexpectedly')); });
  return {
    next: function () {
      if (queue.length) return Promise.resolve(queue.shift());
      if (error) return Promise.reject(error);
      return new Promise(function (resolve, reject) { waiters.push({ resolve: resolve, reject: reject }); });
    }
  };
}

function connect(opts) {
  return new Promise(function (resolve, reject) {
    const onErr = function (e) { reject(e); };
    const sock = opts.secure
      ? tls.connect({ host: opts.host, port: opts.port, servername: opts.host, rejectUnauthorized: opts.rejectUnauthorized !== false }, function () { sock.removeListener('error', onErr); resolve(sock); })
      : net.connect({ host: opts.host, port: opts.port }, function () { sock.removeListener('error', onErr); resolve(sock); });
    sock.once('error', onErr);
    sock.setTimeout(opts.timeout || 20000, function () { sock.destroy(new Error('SMTP timeout')); });
  });
}

async function sendMail(o) {
  const port = Number(o.port) || 465;
  const secure = o.secure != null ? !!o.secure : port === 465;
  let socket = await connect({ host: o.host, port: port, secure: secure, rejectUnauthorized: o.rejectUnauthorized, timeout: o.timeout });
  let rd = makeReader(socket);
  const write = function (s) { socket.write(s + '\r\n'); };
  const expect = async function (prefix) {
    const r = await rd.next();
    if (String(r.code).charAt(0) !== String(prefix).charAt(0) || (String(prefix).length > 1 && String(r.code) !== String(prefix))) {
      throw new Error('SMTP error (' + r.code + '): ' + r.text.split('\n').pop());
    }
    return r;
  };
  const cmd = async function (line, code) { write(line); return expect(code); };

  try {
    await expect('220');
    const helo = os.hostname() || 'localhost';
    const ehlo = await cmd('EHLO ' + helo, '250');
    if (!secure && /STARTTLS/i.test(ehlo.text) && o.starttls !== false) {
      await cmd('STARTTLS', '220');
      socket.removeAllListeners('data'); socket.removeAllListeners('close'); socket.removeAllListeners('error');
      socket = tls.connect({ socket: socket, servername: o.host, rejectUnauthorized: o.rejectUnauthorized !== false });
      await new Promise(function (res, rej) { socket.once('secureConnect', res); socket.once('error', rej); });
      rd = makeReader(socket);
      await cmd('EHLO ' + helo, '250');
    }
    if (o.user) {
      await cmd('AUTH LOGIN', '334');
      await cmd(b64(o.user), '334');
      await cmd(b64(o.pass), '235');
    }
    await cmd('MAIL FROM:<' + o.from + '>', '250');
    await cmd('RCPT TO:<' + o.to + '>', '250');
    await cmd('DATA', '354');
    socket.write(buildMessage(o) + '\r\n.\r\n');
    await expect('250');
    try { write('QUIT'); } catch (e) { /* ignore */ }
    socket.end();
    return true;
  } catch (e) {
    try { socket.destroy(); } catch (x) { /* ignore */ }
    throw e;
  }
}

module.exports = { sendMail: sendMail, buildMessage: buildMessage };
