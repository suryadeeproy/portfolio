/* Chat widget for "Surya's AI". Answers locally with js/brain.js (instant, free).
   If the server has an LLM configured (see README), it streams from /api/chat instead — and falls back to the local engine on any error. */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var KEY = 'sdr_chat_v1';
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fab = $('#chat-fab'), panel = $('#chat'), gate = $('#chat-gate'), body = $('#chat-body'), sug = $('#chat-suggest'), form = $('#chat-form'), input = $('#chat-text');
  var state = { name: '', email: '', history: [], ctx: {} };
  var llm = false, brain = null, busy = false, isOpen = false;

  function load() { try { var s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s === 'object') state = Object.assign(state, s); } catch (e) { /* storage blocked */ } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ name: state.name, email: state.email, history: state.history.slice(-30), ctx: state.ctx })); } catch (e) { /* ignore */ } }
  load();

  fetch('api/config', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (j) { llm = !!j.llm; }).catch(function () { /* static hosting: local engine only */ });

  function getBrain() {
    if (brain) return brain;
    var D = window.__DATA; if (!D || !D.profile) return null;
    brain = Brain.create({ profile: D.profile, projects: D.projects, certificates: D.certs }); return brain;
  }

  /* ---------- safe mini-markdown ---------- */
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inline(s) {
    s = esc(s);
    s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|assets\/|mailto:|tel:)[^)\s]+)\)/g, function (m, t, u) { return '<a href="' + u + '" target="_blank" rel="noopener noreferrer">' + t + '</a>'; });
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    return s;
  }
  function md(text) {
    var out = [], lines = String(text).split('\n'), list = [];
    function flush() { if (list.length) { out.push('<ul>' + list.map(function (l) { return '<li>' + inline(l) + '</li>'; }).join('') + '</ul>'); list = []; } }
    var para = [];
    function flushP() { if (para.length) { out.push('<p>' + para.map(inline).join('<br>') + '</p>'); para = []; } }
    lines.forEach(function (l) {
      if (/^\s*- /.test(l)) { flushP(); list.push(l.replace(/^\s*- /, '')); }
      else if (!l.trim()) { flush(); flushP(); }
      else { flush(); para.push(l); }
    });
    flush(); flushP(); return out.join('');
  }

  /* ---------- UI helpers ---------- */
  function scrollDown() { body.scrollTop = body.scrollHeight; }
  function addMsg(role, text) {
    var el = document.createElement('div'); el.className = 'msg ' + (role === 'me' ? 'me' : 'bot');
    if (role === 'me') el.textContent = text; else el.innerHTML = md(text);
    body.appendChild(el); scrollDown(); return el;
  }
  function typingEl() {
    var el = document.createElement('div'); el.className = 'msg bot'; el.innerHTML = '<span class="typing" aria-label="Typing"><i></i><i></i><i></i></span>'; body.appendChild(el); scrollDown(); return el;
  }
  function showSuggest(list) {
    sug.innerHTML = ''; (list || []).slice(0, 3).forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'sug'; b.textContent = t; b.addEventListener('click', function () { send(t); }); sug.appendChild(b);
    });
    sug.hidden = !(list && list.length);
    scrollDown();
  }
  function streamInto(el, text, done) {
    if (reduce) { el.innerHTML = md(text); scrollDown(); return done(); }
    var parts = text.split(/(\s+)/), i = 0, acc = '', step = Math.max(1, Math.ceil(parts.length / 90));
    (function tick() {
      acc += parts.slice(i, i + step * 2).join(''); i += step * 2;
      el.innerHTML = md(acc); scrollDown();
      if (i < parts.length) setTimeout(tick, 16); else done();
    })();
  }

  /* ---------- sending ---------- */
  function send(text) {
    text = String(text || '').trim(); if (!text || busy) return;
    busy = true; input.value = ''; sug.hidden = true;
    addMsg('me', text); state.history.push({ role: 'user', content: text });
    var tp = typingEl();
    (llm ? askLLM(text, tp) : askLocal(text, tp)).then(function (res) {
      state.history.push({ role: 'assistant', content: res.text });
      if (res.ctx) state.ctx = Object.assign(state.ctx, res.ctx);
      save(); busy = false; showSuggest(res.suggest); input.focus();
    });
  }
  function askLocal(text, tp) {
    var b = getBrain();
    var r = b ? b.answer(text, { name: state.name, lastProject: state.ctx.lastProject, lastTopic: state.ctx.lastTopic }) : { text: 'Still loading. Please try again in a second.', suggest: [] };
    return new Promise(function (resolve) {
      setTimeout(function () {
        tp.className = 'msg bot'; tp.innerHTML = '';
        streamInto(tp, r.text, function () { resolve(r); });
      }, reduce ? 0 : 260 + Math.min(500, text.length * 6));
    });
  }
  function askLLM(text, tp) {
    var hist = state.history.slice(-9, -1);
    return fetch('api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: text, history: hist, ctx: { name: state.name, lastProject: state.ctx.lastProject, lastTopic: state.ctx.lastTopic } }) })
      .then(function (res) {
        var ct = res.headers.get('content-type') || '';
        if (ct.indexOf('text/event-stream') !== -1 && res.body) {
          tp.className = 'msg bot'; tp.innerHTML = '';
          var rd = res.body.getReader(), dec = new TextDecoder(), buf = '', acc = '';
          return (function pump() {
            return rd.read().then(function (x) {
              if (x.done) return { text: acc || '…', suggest: ['What projects have you built?', 'How can I contact you?'] };
              buf += dec.decode(x.value, { stream: true }); var idx;
              while ((idx = buf.indexOf('\n')) !== -1) {
                var line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
                if (line.indexOf('data:') !== 0) continue;
                var p = line.slice(5).trim(); if (p === '[DONE]') continue;
                try { var j = JSON.parse(p); if (j.t) { acc += j.t; tp.innerHTML = md(acc); scrollDown(); } } catch (e) { /* partial */ }
              }
              return pump();
            });
          })();
        }
        return res.json().then(function (j) {
          if (!j || !j.text) throw new Error('bad');
          tp.className = 'msg bot'; tp.innerHTML = '';
          return new Promise(function (resolve) { streamInto(tp, j.text, function () { resolve(j); }); });
        });
      })
      .catch(function () { return askLocal(text, tp); });
  }

  /* ---------- open / close ---------- */
  function renderChat() {
    body.innerHTML = '';
    state.history.forEach(function (m) { addMsg(m.role === 'user' ? 'me' : 'bot', m.content); });
    if (!state.history.length) greet();
  }
  function greet() {
    var b = getBrain(), r = b ? b.answer('hi', { name: state.name }) : { text: 'Hi! Ask me anything about Surya.', suggest: [] };
    addMsg('bot', 'Nice to meet you' + (state.name ? ', ' + state.name.split(' ')[0] : '') + '! ' + r.text.replace(/^(Hey|Hi|Hello)[^!]*!\s*/, ''));
    showSuggest(b ? b.starters : r.suggest);
  }
  function showStage() {
    var ready = !!state.name;
    gate.hidden = ready; body.hidden = !ready; form.hidden = !ready; if (!ready) sug.hidden = true;
    if (ready) { renderChat(); if (state.history.length) showSuggest(['What projects have you built?', 'Why should I hire you?', 'How can I contact you?']); }
  }
  function open() {
    if (isOpen) return; isOpen = true;
    panel.hidden = false; document.body.classList.add('chat-open'); fab.setAttribute('aria-expanded', 'true');
    if (window.matchMedia('(max-width:680px)').matches) document.body.classList.add('lock');
    showStage();
    requestAnimationFrame(function () { panel.classList.add('open'); });
    setTimeout(function () { (state.name ? input : $('#g-name')).focus(); }, 280);
  }
  function close() {
    if (!isOpen) return; isOpen = false; panel.classList.remove('open'); document.body.classList.remove('chat-open', 'lock'); fab.setAttribute('aria-expanded', 'false');
    setTimeout(function () { if (!isOpen) panel.hidden = true; }, 320); fab.focus({ preventScroll: true });
  }
  fab.addEventListener('click', open);
  $('#chat-close').addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && isOpen && !document.querySelector('.allp.open')) close(); });
  $('#chat-clear').addEventListener('click', function () { if (busy) return; state.history = []; state.ctx = {}; save(); body.innerHTML = ''; if (state.name) greet(); });

  gate.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = $('#g-name').value.trim(), m = $('#g-email').value.trim(), err = $('#g-err');
    if (n.length < 2) { err.textContent = 'Please tell me your name.'; return; }
    if (m && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m)) { err.textContent = 'That email looks incorrect. You can also leave it empty.'; return; }
    err.textContent = ''; state.name = n; state.email = m; state.history = []; save();
    try { fetch('api/visitor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: n, email: m }) }).catch(function () { /* optional */ }); } catch (x) { /* ignore */ }
    showStage(); setTimeout(function () { input.focus(); }, 60);
  });
  form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });

  window.PortfolioChat = { open: open, close: close, toggle: function () { isOpen ? close() : open(); }, ask: function (t) { open(); setTimeout(function () { send(t); }, 400); } };
})();
