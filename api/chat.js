'use strict';
/*
 * /api/chat — only used when an OpenAI-compatible LLM is configured (LLM_API_KEY + LLM_MODEL).
 * Without it, the browser answers locally with the built-in engine (public/js/brain.js), which is free and instant.
 * Works with OpenAI, Groq, Google Gemini (OpenAI-compatible endpoint), OpenRouter, Ollama, LM Studio, etc.
 */
const u = require('../lib/util');
const Brain = require('../public/js/brain.js');

const brain = Brain.create({
  profile: require('../public/data/profile.json'),
  projects: require('../public/data/projects.json'),
  certificates: require('../public/data/certificates.json')
});

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') return u.send(res, 405, { ok: false });
  const ip = u.clientIp(req);
  if (!u.rateLimit('chat:' + ip, 40, 10 * 60 * 1000)) return u.send(res, 429, { ok: false, text: 'You are sending messages very quickly. Please wait a moment and try again.' });

  const b = await u.readBody(req, 12000);
  const message = String(b.message || '').slice(0, 600).trim();
  if (!message) return u.send(res, 400, { ok: false });
  const ctx = (b.ctx && typeof b.ctx === 'object') ? { name: String(b.ctx.name || '').slice(0, 60), lastProject: String(b.ctx.lastProject || '').slice(0, 60), lastTopic: String(b.ctx.lastTopic || '').slice(0, 30) } : {};

  // Built-in engine answer, used when no LLM is configured or the LLM fails.
  const local = function () { const r = brain.answer(message, ctx); return u.send(res, 200, { ok: true, text: r.text, suggest: r.suggest, ctx: r.ctx, source: 'local' }); };
  if (!u.llmReady()) return local();

  const c = u.cfg().llm;
  const history = (Array.isArray(b.history) ? b.history : []).slice(-8).map(function (m) {
    return { role: m && m.role === 'assistant' ? 'assistant' : 'user', content: String((m && m.content) || '').slice(0, 600) };
  }).filter(function (m) { return m.content; });
  const messages = [{ role: 'system', content: brain.systemPrompt() + (ctx.name ? '\nThe visitor\'s name is ' + ctx.name + '.' : '') + (brain.relevant(message) ? '\n\nMOST RELEVANT NOTES FOR THIS QUESTION (prefer these):\n' + brain.relevant(message) : '') }].concat(history, [{ role: 'user', content: message }]);

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 25000);
    const r = await fetch(c.base + '/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + c.key },
      body: JSON.stringify({ model: c.model, messages: messages, stream: true, temperature: 0.4, max_tokens: 450 }),
      signal: ctrl.signal
    });
    if (!r.ok || !r.body) { clearTimeout(timer); console.error('[chat] LLM HTTP', r.status); return local(); }

    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    let buf = '', any = false;
    const decoder = new TextDecoder();
    for await (const chunk of r.body) {
      buf += decoder.decode(chunk, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n')) !== -1) {
        const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (payload === '[DONE]') continue;
        try {
          const j = JSON.parse(payload);
          const t = j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content;
          if (t) { any = true; res.write('data: ' + JSON.stringify({ t: t }) + '\n\n'); }
        } catch (e) { /* partial JSON, ignore */ }
      }
    }
    clearTimeout(timer);
    if (!any) { const rr = brain.answer(message, ctx); res.write('data: ' + JSON.stringify({ t: rr.text }) + '\n\n'); }
    res.write('data: [DONE]\n\n');
    return res.end();
  } catch (e) {
    console.error('[chat] LLM error:', e.message);
    if (res.headersSent) { try { res.write('data: [DONE]\n\n'); res.end(); } catch (x) { /* ignore */ } return; }
    return local();
  }
};
