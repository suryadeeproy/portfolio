/* Surya Deep Roy — portfolio front end. Vanilla JS, no dependencies.
   Everything dynamic (projects, certificates, skills, contact details) is rendered from /data/*.json */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var finePointer = window.matchMedia('(pointer: fine)').matches;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ext = 'target="_blank" rel="noopener noreferrer"';
  var ARROW = '<svg class="arrow" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var GH = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.15-1.11-1.46-1.11-1.46-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.9 1.52 2.35 1.08 2.92.83.09-.65.35-1.08.63-1.33-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.64 0 0 .84-.27 2.75 1.02a9.5 9.5 0 0 1 5 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.37.2 2.39.1 2.64.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.93.36.31.68.92.68 1.85v2.74c0 .27.18.58.69.48A10 10 0 0 0 12 2Z"/></svg>';
  var LI = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M4.98 3.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5ZM3 9.75h4V21H3V9.75Zm6.5 0h3.84v1.54h.06c.53-1 1.84-2.05 3.79-2.05 4.05 0 4.8 2.67 4.8 6.14V21h-4v-4.9c0-1.17-.02-2.67-1.63-2.67-1.63 0-1.88 1.27-1.88 2.58V21h-4V9.75Z"/></svg>';
  var LC = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M13.48 2.5a1.1 1.1 0 0 0-.78.33L4.2 11.5a1.1 1.1 0 0 0 0 1.55l5.4 5.43a1.1 1.1 0 0 0 1.56-1.56L6.55 12.3l7.7-7.82a1.1 1.1 0 0 0-.77-1.98Zm1.9 14.1-3.5 0a1.1 1.1 0 1 0 0 2.2h3.5a1.1 1.1 0 0 0 0-2.2Z"/></svg>';

  var DATA = window.__DATA = {};
  var pageLoadedAt = Date.now();

  /* ------------------------------------------------------------------ toast */
  var toastTimer;
  function toast(msg) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, 2200);
  }
  function copy(text, label) {
    var done = function () { toast((label || 'Copied') + ' ✓'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) { toast('Copy failed'); } document.body.removeChild(ta);
    }
  }

  /* ------------------------------------------------------------------ data */
  function getJSON(u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error(u); return r.json(); }); }
  var splashPct = 0, splashTimer;
  function splashTick(target) {
    clearInterval(splashTimer);
    splashTimer = setInterval(function () {
      splashPct = Math.min(target, splashPct + Math.ceil((target - splashPct) / 6) + 1);
      $('#splash-pct').textContent = splashPct; $('#splash-fill').style.width = splashPct + '%';
      if (splashPct >= target) clearInterval(splashTimer);
    }, 40);
  }
  splashTick(70);

  Promise.all([getJSON('data/profile.json'), getJSON('data/projects.json'), getJSON('data/certificates.json')]).then(function (r) {
    DATA.profile = r[0]; DATA.projects = r[1]; DATA.certs = r[2];
    init();
  }).catch(function (e) {
    console.error(e);
    $('#splash').classList.add('done'); document.body.classList.add('ready');
    $$('.rv').forEach(function (n) { n.classList.add('in'); });
  });

  function init() {
    var P = DATA.profile;
    renderHero(P); renderStats(P); renderAbout(P); renderSkills(P); renderProjects(); renderExperience(P); renderCerts(P); renderContact(P); setupSplit();
    $('#year').textContent = new Date().getFullYear();
    setupNav(); setupReveal(); setupCursor(); setupStars(); setupTilt(); setupAllProjects(); setupAllCerts(); setupForm(P); setupChatButtons(); setupFx(); setupMorph();
    splashTick(100);
    setTimeout(function () { $('#splash').classList.add('done'); document.body.classList.add('ready'); window.dispatchEvent(new Event('portfolio:ready')); }, reduce ? 0 : 1100);
  }

  /* ------------------------------------------------------------------ hero */
  function renderHero(P) {
    $('#hero-status').textContent = P.status;
    $('#hero-lede').textContent = P.headline;
    $('#contact-status').textContent = 'Available for internships and entry-level roles';
    var roles = P.roles || [], i = 0, ch = 0, del = false, el = $('#role-type');
    if (reduce) { el.textContent = roles.join(' · '); return; }
    (function tick() {
      var w = roles[i % roles.length];
      ch += del ? -1 : 1; el.textContent = w.slice(0, ch);
      var wait = del ? 38 : 85;
      if (!del && ch === w.length) { wait = 1700; del = true; } else if (del && ch === 0) { del = false; i++; wait = 350; }
      setTimeout(tick, wait);
    })();
    var chrome = $('#chrome-name'), hero = $('#home');
    hero.addEventListener('pointermove', function (e) {
      var b = chrome.getBoundingClientRect();
      chrome.style.setProperty('--mx', (e.clientX - b.left) + 'px'); chrome.style.setProperty('--my', (e.clientY - b.top) + 'px');
    });
  }

  /* ------------------------------------------------------------------ stats */
  function renderStats(P) {
    var live = DATA.projects.filter(function (p) { return /live/i.test(p.status || ''); }).length;
    var items = [
      { v: DATA.projects.length, s: '+', l: 'Projects shipped (' + live + ' live)' },
      { v: 100, s: '+', l: 'LeetCode problems solved' },
      { v: 8.07, s: '', l: 'CGPA, B.Tech CSE', dec: 2 },
      { v: 99, s: '/100', l: 'NPTEL Java, top 2% in India' }
    ];
    $('#stats').innerHTML = items.map(function (it) {
      return '<div class="stat rv"><b data-count="' + it.v + '" data-dec="' + (it.dec || 0) + '" data-suf="' + it.s + '">0' + it.s + '</b><span>' + esc(it.l) + '</span></div>';
    }).join('');
    var chipA = $('.chip-a'); if (chipA) chipA.innerHTML = '<b>' + live + '</b> live projects';
  }
  function countUp(el) {
    var end = parseFloat(el.dataset.count), dec = +el.dataset.dec, suf = el.dataset.suf, t0 = performance.now(), dur = 1400;
    if (reduce) { el.textContent = end.toFixed(dec) + suf; return; }
    (function f(t) {
      var k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = (end * e).toFixed(dec) + suf; if (k < 1) requestAnimationFrame(f);
    })(t0);
  }

  /* ------------------------------------------------------------------ about */
  function renderAbout(P) {
    var words = P.about.split(/\s+/);
    $('#about-text').innerHTML = words.map(function (w) { return '<span class="w">' + esc(w) + '</span>'; }).join(' ');
    var ed = P.education, ex = (P.experience || [])[0];
    $('#facts').innerHTML = [
      ['Education', ed.school, ed.degree.replace('Bachelor of Technology in ', 'B.Tech, ') + ' · ' + ed.period],
      ['Based in', P.location, 'India Standard Time (UTC+5:30)'],
      ex ? ['Right now', ex.role + ' @ ' + ex.org, ex.period + ' · ' + ex.type] : null,
      ['Focus', 'Python · ML · Full-stack', 'Data analysis, NLP, APIs and clean interfaces']
    ].filter(Boolean).map(function (f, i) {
      return '<div class="fact rv" style="--d:' + (i * .08) + 's"><small>' + esc(f[0]) + '</small><b>' + esc(f[1]) + '</b><span>' + esc(f[2]) + '</span></div>';
    }).join('');
    var words$ = $$('.reveal-text .w'), box = $('#about-text'), img = $('.ap-frame img');
    function onScroll() {
      var r = box.getBoundingClientRect(), vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * .86 - r.top) / (r.height + vh * .36)));
      var lit = Math.floor(p * (words$.length + 2));
      words$.forEach(function (w, i) { w.classList.toggle('lit', i < lit); });
      var pr = $('#about-photo').getBoundingClientRect(); var k = (pr.top + pr.height / 2 - vh / 2) / vh;
      if (img && !reduce) img.style.setProperty('--py', (-k * 34 - 20) + 'px');
    }
    if (reduce) words$.forEach(function (w) { w.classList.add('lit'); }); else { window.addEventListener('scroll', onScroll, { passive: true }); window.addEventListener('resize', onScroll); onScroll(); }
  }

  /* ------------------------------------------------------------------ skills ("what I do" + stack) */
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function renderSkills(P) {
    var S = P.services || [];
    $('#wdo').innerHTML = S.map(function (s, i) {
      return '<article class="wd rv' + (i === 0 ? ' open' : '') + '" style="--d:' + (i * .06) + 's"><button class="wd-h" type="button" aria-expanded="' + (i === 0) + '" aria-controls="wd-b' + i + '"><span class="wd-n">' + pad(i + 1) + '</span><span class="wd-t">' + esc(s.title) + '<small>' + esc(s.line) + '</small></span><span class="wd-i" aria-hidden="true"></span></button>' +
        '<div class="wd-b" id="wd-b' + i + '"><div><p>' + esc(s.text) + '</p><div class="tags">' + (s.tags || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></div></div></article>';
    }).join('');
    var rows = $$('.wd');
    function openRow(r) { rows.forEach(function (x) { var on = x === r; x.classList.toggle('open', on); $('.wd-h', x).setAttribute('aria-expanded', on); }); }
    rows.forEach(function (r) {
      $('.wd-h', r).addEventListener('click', function () { if (r.classList.contains('open')) { r.classList.remove('open'); $('.wd-h', r).setAttribute('aria-expanded', 'false'); } else openRow(r); });
      if (finePointer) r.addEventListener('mouseenter', function () { if (!r.classList.contains('open')) openRow(r); });
    });

    var order = ['Languages', 'Backend', 'Frontend', 'Databases', 'Tools', 'ML & Data', 'Concepts'];
    var groups = P.skills.slice().sort(function (a, b) { var x = order.indexOf(a.group), y = order.indexOf(b.group); return (x < 0 ? 99 : x) - (y < 0 ? 99 : y); });
    $('#bento').innerHTML = groups.map(function (g, i) {
      return '<div class="sg rv" style="--d:' + (i * .05) + 's"><h3>' + esc(g.group) + '<span>' + pad(g.items.length) + '</span></h3><div class="tags">' + g.items.map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div></div>';
    }).join('');
    $$('.sg').forEach(function (c) {
      c.addEventListener('pointermove', function (e) { var b = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - b.left) + 'px'); c.style.setProperty('--my', (e.clientY - b.top) + 'px'); });
    });
    var all = []; P.skills.forEach(function (g) { g.items.forEach(function (t) { if (all.indexOf(t) < 0) all.push(t); }); });
    var half = Math.ceil(all.length / 2), a = all.slice(0, half), b = all.slice(half);
    var row = function (arr, cls) { var h = arr.map(function (t) { return '<span>' + esc(t) + '</span>'; }).join(''); return '<div class="mq ' + cls + '">' + h + h + '</div>'; };
    $('#marquees').innerHTML = row(a, '') + row(b, 'rev');
  }

  /* ------------------------------------------------------------------ projects */
  function pickFeatured() {
    var all = DATA.projects, f = all.filter(function (p) { return p.featured; });
    if (f.length < 3) all.forEach(function (p) { if (f.length < 3 && f.indexOf(p) < 0) f.push(p); });
    return f.slice(0, 3);
  }
  function btns(p) {
    return (p.live ? '<a class="btn btn-solid btn-sm" href="' + esc(p.live) + '" ' + ext + '>Live demo ' + ARROW + '</a>' : '') +
      (p.github ? '<a class="btn btn-outline btn-sm" href="' + esc(p.github) + '" ' + ext + '>' + GH + ' GitHub</a>' : '');
  }
  function cardHTML(p, i, eager) {
    var imgs = p.images || [], st = p.stack || [];
    return '<article class="pc" data-id="' + esc(p.id) + '" tabindex="0" role="button" aria-label="Quick view: ' + esc(p.name) + '">' +
      '<div class="pc-media" data-shots>' + imgs.map(function (s, k) { return '<img src="' + esc(s) + '" alt="' + (k === 0 ? esc(p.name) + ' screenshot' : '') + '" width="1354" height="630" ' + (k === 0 && eager ? '' : 'loading="lazy" ') + 'class="' + (k === 0 ? 'on' : '') + '" draggable="false">'; }).join('') +
      '<span class="pc-no">' + pad(i + 1) + '</span>' + (/live/i.test(p.status || '') ? '<span class="pill-live">Live</span>' : '') + '<span class="pc-view">Quick view</span></div>' +
      '<div class="pc-body"><span class="pc-cat">' + esc(p.category || 'Project') + '</span><h3>' + esc(p.name) + '</h3><p class="kick">' + esc(p.kicker) + '</p><p class="d">' + esc(p.description) + '</p>' +
      '<div class="tags">' + st.slice(0, 4).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + (st.length > 4 ? '<span class="tag more">+' + (st.length - 4) + '</span>' : '') + '</div>' +
      '<div class="proj-btns">' + btns(p) + '</div></div></article>';
  }
  function renderProjects() {
    var f = pickFeatured();
    $('#featured').innerHTML = f.map(function (p, i) { return '<div class="pc-slot rv" style="--d:' + (i * .1) + 's">' + cardHTML(p, i, true) + '</div>'; }).join('');
    $('#all-count').textContent = DATA.projects.length;
    bindCards($('#featured'));
  }
  /* shared behaviour for every project card: spotlight, 3D tilt, hover slideshow, open quick view */
  function bindCards(root) {
    var cur = null, timer = null;
    function reset(c) { if (!c) return; c.style.setProperty('--rx', '0deg'); c.style.setProperty('--ry', '0deg'); stopShow(c); }
    function startShow(c) {
      var imgs = $$('.pc-media img', c); if (imgs.length < 2 || reduce) return; stopShow(c);
      var k = imgs.findIndex(function (x) { return x.classList.contains('on'); });
      timer = setInterval(function () { imgs[k].classList.remove('on'); k = (k + 1) % imgs.length; imgs[k].classList.add('on'); }, 1300);
    }
    function stopShow(c) {
      clearInterval(timer); var imgs = $$('.pc-media img', c); if (!imgs.length) return;
      imgs.forEach(function (x, k) { x.classList.toggle('on', k === 0); });
    }
    root.addEventListener('pointermove', function (e) {
      var c = e.target.closest && e.target.closest('.pc'); if (c !== cur) { reset(cur); cur = c; if (c && e.pointerType === 'mouse') startShow(c); }
      if (!c || e.pointerType !== 'mouse') return;
      var b = c.getBoundingClientRect(), px = (e.clientX - b.left) / b.width - .5, py = (e.clientY - b.top) / b.height - .5;
      c.style.setProperty('--mx', (e.clientX - b.left) + 'px'); c.style.setProperty('--my', (e.clientY - b.top) + 'px');
      if (!reduce) { c.style.setProperty('--ry', (px * 8) + 'deg'); c.style.setProperty('--rx', (-py * 8) + 'deg'); }
    });
    root.addEventListener('pointerleave', function () { reset(cur); cur = null; });
    root.addEventListener('click', function (e) {
      if (e.target.closest('a')) return; var c = e.target.closest('.pc'); if (c) openView(c.dataset.id, c);
    });
    root.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('pc')) { e.preventDefault(); openView(e.target.dataset.id, e.target); }
    });
  }

  /* ---------- quick-view window ---------- */
  var pvOpen = false, pvLast = null, allpOpen = false, allcOpen = false, cvOpen = false;
  function syncLock() { document.body.classList.toggle('lock', pvOpen || allpOpen || allcOpen || cvOpen); }
  function openView(id, from) {
    var p = DATA.projects.filter(function (x) { return x.id === id; })[0]; if (!p) return;
    var pv = $('#pv'), imgs = p.images || [];
    $('#pv-main').innerHTML = imgs[0] ? '<img src="' + esc(imgs[0]) + '" alt="' + esc(p.name) + ' screenshot 1">' : '';
    $('#pv-thumbs').innerHTML = imgs.length > 1 ? imgs.map(function (s, k) { return '<button type="button" class="' + (k === 0 ? 'on' : '') + '" aria-label="Show screenshot ' + (k + 1) + '"><img src="' + esc(s) + '" alt="" draggable="false"></button>'; }).join('') : '';
    $$('#pv-thumbs button').forEach(function (b, k) {
      b.addEventListener('click', function () { $$('#pv-thumbs button').forEach(function (x) { x.classList.toggle('on', x === b); }); $('#pv-main').innerHTML = '<img src="' + esc(imgs[k]) + '" alt="' + esc(p.name) + ' screenshot ' + (k + 1) + '">'; });
    });
    $('#pv-info').innerHTML = '<span class="pc-cat">' + esc(p.category || 'Project') + (/live/i.test(p.status || '') ? ' · Live' : '') + '</span><h2 id="pv-title">' + esc(p.name) + '</h2><p class="kick">' + esc(p.kicker) + '</p><p class="d">' + esc(p.description) + '</p>' +
      '<ul class="hl">' + (p.highlights || []).map(function (h) { return '<li>' + esc(h) + '</li>'; }).join('') + '</ul>' +
      '<div class="tags">' + (p.stack || []).map(function (t) { return '<span class="tag">' + esc(t) + '</span>'; }).join('') + '</div><div class="proj-btns">' + btns(p) + '</div>';
    pvLast = from || document.activeElement; pv.hidden = false; pvOpen = true; syncLock();
    requestAnimationFrame(function () { pv.classList.add('open'); }); setTimeout(function () { var x = $('.pv-x'); x && x.focus(); }, 60);
  }
  function closeView() {
    if (!pvOpen) return; var pv = $('#pv'); pv.classList.remove('open'); pvOpen = false; syncLock();
    setTimeout(function () { pv.hidden = true; }, 320); if (pvLast && pvLast.focus) pvLast.focus();
  }

  /* ---------- all-projects overlay ---------- */
  function setupAllProjects() {
    var ov = $('#allp'), grid = $('#allp-grid'), filters = $('#allp-filters'), search = $('#allp-search'), empty = $('#allp-empty'), cat = 'All', lastFocus;
    var cats = ['All'].concat(DATA.projects.map(function (p) { return p.category || 'Other'; }).filter(function (c, i, a) { return a.indexOf(c) === i; }));
    filters.innerHTML = cats.map(function (c) { return '<button type="button" class="fchip' + (c === 'All' ? ' on' : '') + '" data-c="' + esc(c) + '">' + esc(c) + '</button>'; }).join('');
    $('#allp-count').textContent = DATA.projects.length;
    bindCards(grid);
    function draw() {
      var q = search.value.trim().toLowerCase();
      var list = DATA.projects.filter(function (p) {
        var hay = (p.name + ' ' + p.kicker + ' ' + p.description + ' ' + (p.stack || []).join(' ') + ' ' + p.category).toLowerCase();
        return (cat === 'All' || p.category === cat) && (!q || hay.indexOf(q) !== -1);
      });
      grid.innerHTML = list.map(function (p, i) { return '<div class="pc-slot" style="animation-delay:' + (i * .05) + 's">' + cardHTML(p, i, false) + '</div>'; }).join('');
      empty.hidden = list.length > 0;
    }
    function open() {
      lastFocus = document.activeElement; ov.hidden = false; allpOpen = true; syncLock(); draw();
      requestAnimationFrame(function () { ov.classList.add('open'); ov.scrollTop = 0; }); setTimeout(function () { $('#allp-close').focus(); }, 60);
      history.replaceState(null, '', '#all-projects');
    }
    function close() {
      ov.classList.remove('open'); allpOpen = false; syncLock();
      setTimeout(function () { ov.hidden = true; }, 350); if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (location.hash === '#all-projects') history.replaceState(null, '', '#projects');
    }
    $('#open-all').addEventListener('click', open); $('#allp-close').addEventListener('click', close);
    $$('[data-pv-close]').forEach(function (b) { b.addEventListener('click', closeView); });
    document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (pvOpen) closeView(); else if (!ov.hidden) close(); });
    search.addEventListener('input', draw);
    filters.addEventListener('click', function (e) {
      var b = e.target.closest('.fchip'); if (!b) return; cat = b.dataset.c;
      $$('.fchip', filters).forEach(function (x) { x.classList.toggle('on', x === b); }); draw();
    });
    if (location.hash === '#all-projects') open();
    window.addEventListener('hashchange', function () { if (location.hash === '#all-projects' && ov.hidden) open(); });
  }

  /* ------------------------------------------------------------------ experience */
  function renderExperience(P) {
    var ed = P.education;
    var items = (P.experience || []).map(function (e, i) {
      return '<article class="tl now rv"><div class="tl-top"><div><h3>' + esc(e.role) + '</h3><div class="org">' + esc(e.org) + '</div></div><span class="per"><span class="live-dot"></span>' + esc(e.period) + '</span></div>' +
        '<p class="meta">' + esc(e.type) + ' · ' + esc(e.focus) + '</p><ul>' + e.points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ul>' +
        '<div class="tags">' + ['Python', 'Pandas', 'Scikit-learn', 'Power BI', 'Excel', 'React'].map(function (t) { return '<span class="tag">' + t + '</span>'; }).join('') + '</div></article>';
    });
    items.push('<article class="tl rv"><div class="tl-top"><div><h3>' + esc(ed.school) + '</h3><div class="org">' + esc(ed.degree) + '</div></div><span class="per">' + esc(ed.period) + '</span></div>' +
      '<p class="meta">' + esc(ed.place) + '</p><div class="edu-grid"><div><b>' + esc(ed.cgpa.split('/')[0]) + '</b><span>CGPA (out of 10)</span></div><div><b>' + esc(ed.classXII) + '</b><span>Class XII</span></div><div><b>' + esc(ed.classX) + '</b><span>Class X</span></div></div></article>');
    $('#timeline').innerHTML = items.join('');
  }

  /* ------------------------------------------------------------------ certs */
  function renderCerts(P) {
    $('#ach').innerHTML = P.achievements.map(function (a, i) {
      var teach = /students/i.test(a.label);
      return '<div class="ach-card rv' + (teach ? ' teach' : '') + '" style="--d:' + (i * .08) + 's"><b>' + esc(a.value) + '</b><strong>' + esc(a.label) + '</strong><p>' + esc(a.detail) + '</p></div>';
    }).join('');
    var top = pickFeaturedCerts();
    $('#cert-grid').innerHTML = top.map(function (c, i) { return '<div class="cert-slot rv" style="--d:' + (i * .08) + 's">' + certHTML(c, i) + '</div>'; }).join('');
    $('#certs-all-count').textContent = DATA.certs.length;
    bindCerts($('#cert-grid'));
  }
  /* top 3 = the first three certificates marked "featured": true in certificates.json (falls back to the first three) */
  function pickFeaturedCerts() {
    var all = DATA.certs, f = all.filter(function (c) { return c.featured; });
    if (f.length < 3) all.forEach(function (c) { if (f.length < 3 && f.indexOf(c) < 0) f.push(c); });
    return f.slice(0, 3);
  }
  function certHTML(c, i) {
    return '<article class="cert" data-id="' + esc(c.id) + '" tabindex="0" role="button" aria-label="Preview certificate: ' + esc(c.title) + '">' +
      '<div class="cert-img"><img src="' + esc(c.thumb) + '" alt="' + esc(c.title) + ' certificate" loading="lazy" draggable="false" onerror="this.remove()"><span class="cert-no">' + pad(i + 1) + '</span>' + (c.score ? '<span class="cert-score">' + esc(c.score) + '</span>' : '') + '</div>' +
      '<div class="cert-body"><span class="cert-iss">' + esc(c.issuer) + '</span><h3>' + esc(c.title) + '</h3><span class="dt">' + esc(c.date) + '</span>' + (c.note ? '<span class="nt">' + esc(c.note) + '</span>' : '') +
      '<div class="proj-btns"><a class="btn btn-solid btn-sm" href="' + esc(c.file) + '" ' + ext + '>View ' + ARROW + '</a>' + (c.verify ? '<a class="btn btn-outline btn-sm" href="' + esc(c.verify) + '" ' + ext + '>Verify</a>' : '') + '</div></div></article>';
  }
  function bindCerts(root) {
    root.addEventListener('click', function (e) { if (e.target.closest('a')) return; var c = e.target.closest('.cert'); if (c) openCert(c.dataset.id, c); });
    root.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('cert')) { e.preventDefault(); openCert(e.target.dataset.id, e.target); }
    });
  }
  var cvLast = null;
  function openCert(id, from) {
    var c = DATA.certs.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var cv = $('#cv');
    $('#cv-main').innerHTML = '<img src="' + esc(c.thumb) + '" alt="' + esc(c.title) + ' certificate" onerror="this.remove()">';
    $('#cv-info').innerHTML = '<span class="pc-cat">' + esc(c.issuer) + '</span><h2 id="cv-title">' + esc(c.title) + '</h2>' +
      '<div class="cv-meta"><span>' + esc(c.date) + '</span>' + (c.score ? '<span class="pill-live">Score ' + esc(c.score) + '</span>' : '') + '</div>' +
      (c.note ? '<p class="d">' + esc(c.note) + '</p>' : '') +
      (c.why ? '<div class="cv-why"><b>Why it matters</b>' + esc(c.why) + '</div>' : '') +
      '<div class="proj-btns"><a class="btn btn-solid btn-sm" href="' + esc(c.file) + '" ' + ext + '>Open certificate ' + ARROW + '</a>' + (c.verify ? '<a class="btn btn-outline btn-sm" href="' + esc(c.verify) + '" ' + ext + '>Verify online</a>' : '') + '</div>';
    cvLast = from || document.activeElement; cv.hidden = false; cvOpen = true; syncLock();
    requestAnimationFrame(function () { cv.classList.add('open'); }); setTimeout(function () { var x = $('#cv .pv-x'); x && x.focus(); }, 60);
  }
  function closeCert() {
    if (!cvOpen) return; var cv = $('#cv'); cv.classList.remove('open'); cvOpen = false; syncLock();
    setTimeout(function () { cv.hidden = true; }, 320); if (cvLast && cvLast.focus) cvLast.focus();
  }

  /* ---------- all-certificates overlay ---------- */
  function setupAllCerts() {
    var ov = $('#allc'), grid = $('#allc-grid'), filters = $('#allc-filters'), search = $('#allc-search'), empty = $('#allc-empty'), prov = 'All', lastFocus;
    var provider = function (c) { return c.provider || String(c.issuer || 'Other').split('·')[0].trim() || 'Other'; };
    var provs = ['All'].concat(DATA.certs.map(provider).filter(function (x, i, a) { return a.indexOf(x) === i; }));
    filters.innerHTML = provs.map(function (p) { return '<button type="button" class="fchip' + (p === 'All' ? ' on' : '') + '" data-c="' + esc(p) + '">' + esc(p) + '</button>'; }).join('');
    $('#allc-count').textContent = DATA.certs.length;
    bindCerts(grid);
    function draw() {
      var q = search.value.trim().toLowerCase();
      var list = DATA.certs.filter(function (c) {
        var hay = (c.title + ' ' + c.issuer + ' ' + provider(c) + ' ' + c.date + ' ' + (c.note || '') + ' ' + (c.score || '')).toLowerCase();
        return (prov === 'All' || provider(c) === prov) && (!q || hay.indexOf(q) !== -1);
      });
      grid.innerHTML = list.map(function (c, i) { return '<div class="cert-slot" style="animation-delay:' + (i * .05) + 's">' + certHTML(c, DATA.certs.indexOf(c)) + '</div>'; }).join('');
      empty.hidden = list.length > 0;
    }
    function open() {
      lastFocus = document.activeElement; ov.hidden = false; allcOpen = true; syncLock(); draw();
      requestAnimationFrame(function () { ov.classList.add('open'); ov.scrollTop = 0; }); setTimeout(function () { $('#allc-close').focus(); }, 60);
      history.replaceState(null, '', '#all-certificates');
    }
    function close() {
      ov.classList.remove('open'); allcOpen = false; syncLock();
      setTimeout(function () { ov.hidden = true; }, 350); if (lastFocus && lastFocus.focus) lastFocus.focus();
      if (location.hash === '#all-certificates') history.replaceState(null, '', '#certs');
    }
    $('#open-certs').addEventListener('click', open); $('#allc-close').addEventListener('click', close);
    $$('[data-cv-close]').forEach(function (b) { b.addEventListener('click', closeCert); });
    document.addEventListener('keydown', function (e) { if (e.key !== 'Escape') return; if (cvOpen) closeCert(); else if (!ov.hidden) close(); });
    search.addEventListener('input', draw);
    filters.addEventListener('click', function (e) {
      var b = e.target.closest('.fchip'); if (!b) return; prov = b.dataset.c;
      $$('.fchip', filters).forEach(function (x) { x.classList.toggle('on', x === b); }); draw();
    });
    if (location.hash === '#all-certificates') open();
    window.addEventListener('hashchange', function () { if (location.hash === '#all-certificates' && ov.hidden) open(); });
  }

  /* ------------------------------------------------------------------ contact */
  function renderContact(P) {
    var L = P.links || {};
    var ic = function (p) { return '<span class="cc-ic"><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">' + p + '</svg></span>'; };
    var rows = '' +
      '<div class="cc-row">' + ic('<path d="M3 6h18v12H3zM3 7l9 7 9-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>') + '<div class="cc-t"><small>Email</small><a href="mailto:' + esc(P.email) + '">' + esc(P.email) + '</a></div><div class="cc-act"><button class="mini" type="button" data-copy="' + esc(P.email) + '" data-label="Email copied">Copy</button></div></div>' +
      '<div class="cc-row">' + ic('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>') + '<div class="cc-t"><small>Phone / WhatsApp</small><a href="tel:' + esc(P.phone.replace(/\s/g, '')) + '">' + esc(P.phone) + '</a></div><div class="cc-act"><button class="mini" type="button" data-copy="' + esc(P.phone) + '" data-label="Number copied">Copy</button></div></div>' +
      '<div class="cc-row">' + ic('<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21Z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="9.5" r="2.4" fill="none" stroke="currentColor" stroke-width="1.8"/>') + '<div class="cc-t"><small>Based in</small><span>' + esc(P.location) + '</span></div></div>' +
      '<div class="cc-row"><div class="socials">' +
      (L.github ? '<a class="soc" href="' + esc(L.github) + '" ' + ext + '>' + GH + 'GitHub</a>' : '') +
      (L.linkedin ? '<a class="soc" href="' + esc(L.linkedin) + '" ' + ext + '>' + LI + 'LinkedIn</a>' : '') +
      (L.leetcode ? '<a class="soc" href="' + esc(L.leetcode) + '" ' + ext + '>' + LC + 'LeetCode</a>' : '') +
      '<a class="soc" href="' + esc(P.resume) + '" download="Surya_Deep_Roy_Resume.pdf">Resume ↓</a></div></div>';
    $('#contact-card').innerHTML = rows;
    $$('[data-copy]').forEach(function (b) { b.addEventListener('click', function () { copy(b.dataset.copy, b.dataset.label); }); });
  }

  function setupForm(P) {
    var form = $('#contact-form'), btn = $('#send-btn'), status = $('#form-status'), done = $('#form-done'), subject = 'Internship / job opportunity';
    $('#subject-pills').addEventListener('click', function (e) {
      var b = e.target.closest('.pill'); if (!b) return; subject = b.dataset.v;
      $$('.pill', form).forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); });
    });
    function setErr(field, msg) {
      var e = $('[data-err="' + field + '"]', form); if (e) e.textContent = msg || '';
      var lab = e && e.closest('.field'); if (lab) lab.classList.toggle('bad', !!msg);
    }
    ['name', 'email', 'message'].forEach(function (f) { var el = $('#f-' + f); el.addEventListener('input', function () { setErr(f, ''); }); });
    form.addEventListener('submit', function (ev) {
      ev.preventDefault(); status.textContent = ''; status.className = 'form-status';
      var v = { name: $('#f-name').value.trim(), email: $('#f-email').value.trim(), message: $('#f-message').value.trim() }, bad = false;
      ['name', 'email', 'message'].forEach(function (f) { setErr(f, ''); });
      if (v.name.length < 2) { setErr('name', 'Please enter your name.'); bad = true; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.email)) { setErr('email', 'Please enter a valid email address.'); bad = true; }
      if (v.message.length < 10) { setErr('message', 'Please write at least a sentence (10+ characters).'); bad = true; }
      if (bad) { var first = $('.field.bad input, .field.bad textarea', form); if (first) first.focus(); return; }
      btn.classList.add('loading'); $('.send-label', btn).textContent = 'Sending…';
      fetch('api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: v.name, email: v.email, subject: subject, message: v.message, website: $('#f-website').value, t: pageLoadedAt }) })
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok && j.ok, j: j, status: r.status }; }); })
        .then(function (res) {
          if (res.ok) { done.hidden = false; form.reset(); return; }
          if (res.j && res.j.field) { setErr(res.j.field, res.j.message); return; }
          throw new Error(res.j && res.j.message || 'failed');
        })
        .catch(function () {
          var body = 'Hi Surya,\n\n' + v.message + '\n\n— ' + v.name + ' (' + v.email + ')';
          status.className = 'form-status bad';
          status.innerHTML = 'Couldn\'t send right now. <a href="mailto:' + esc(P.email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body) + '">Click here to email me directly</a> and your message will be pre-filled.';
        })
        .then(function () { btn.classList.remove('loading'); $('.send-label', btn).textContent = 'Send message'; });
    });
    $('#send-another').addEventListener('click', function () { done.hidden = true; $('#f-name').focus(); });
  }

  /* ------------------------------------------------------------------ nav + reveal + misc */
  function setupNav() {
    var nav = $('#nav'), bar = $('#progress'), links = $$('[data-spy]'), burger = $('#burger');
    var secs = links.map(function (a) { return document.getElementById(a.dataset.spy); });
    function onScroll() {
      var y = window.scrollY, h = document.documentElement.scrollHeight - window.innerHeight;
      nav.classList.toggle('scrolled', y > 30); bar.style.transform = 'scaleX(' + (h > 0 ? y / h : 0) + ')';
      var cur = 0; secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < window.innerHeight * .4) cur = i; });
      links.forEach(function (a, i) { a.classList.toggle('on', i === cur); });
    }
    var dn = $('#dots-nav'); dn.innerHTML = links.map(function (a) { return '<a href="#' + a.dataset.spy + '" data-dot="' + a.dataset.spy + '" aria-label="' + a.textContent + '"><span>' + a.textContent + '</span></a>'; }).join('');
    var dots = $$('a', dn);
    var _on = onScroll; onScroll = function () { _on(); var cur = 0; secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < window.innerHeight * .4) cur = i; }); dots.forEach(function (d, i) { d.classList.toggle('on', i === cur); }); };
    window.addEventListener('scroll', onScroll, { passive: true }); onScroll();
    function setMenu(o) { nav.classList.toggle('menu-open', o); burger.setAttribute('aria-expanded', o); document.body.classList.toggle('lock', o); }
    burger.addEventListener('click', function () { setMenu(!nav.classList.contains('menu-open')); });
    $$('#nav-links a').forEach(function (a) { a.addEventListener('click', function () { setMenu(false); }); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setMenu(false); });
  }
  function setupReveal() {
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) {
        if (!x.isIntersecting) return; x.target.classList.add('in'); io.unobserve(x.target);
        var c = x.target.querySelector('[data-count]'); if (c) countUp(c);
        if (x.target.matches('[data-count]')) countUp(x.target);
      });
    }, { threshold: .12, rootMargin: '0px 0px -6% 0px' });
    $$('.rv').forEach(function (n) { io.observe(n); });
  }
  function setupCursor() {
    var g = $('#cursor-glow'); if (!finePointer || reduce) return;
    var x = 0, y = 0, tx = 0, ty = 0, raf;
    window.addEventListener('pointermove', function (e) { tx = e.clientX; ty = e.clientY; g.classList.add('on'); if (!raf) raf = requestAnimationFrame(loop); });
    function loop() { x += (tx - x) * .12; y += (ty - y) * .12; g.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)'; raf = (Math.abs(tx - x) + Math.abs(ty - y) > .5) ? requestAnimationFrame(loop) : 0; }
    document.addEventListener('mouseleave', function () { g.classList.remove('on'); });
  }
  function setupTilt() {
    if (!finePointer || reduce) return;
    function bind(el, max) {
      el.addEventListener('pointermove', function (e) {
        var b = el.getBoundingClientRect(), px = (e.clientX - b.left) / b.width - .5, py = (e.clientY - b.top) / b.height - .5;
        el.style.setProperty('--ry', (px * max) + 'deg'); el.style.setProperty('--rx', (-py * max) + 'deg');
      });
      el.addEventListener('pointerleave', function () { el.style.setProperty('--ry', '0deg'); el.style.setProperty('--rx', '0deg'); });
    }
    $$('[data-tilt]').forEach(function (d) { bind(d, 7); });
    var card = $('#hero-card'); if (card) { var id = $('#id-card'); card.addEventListener('pointermove', function (e) { var b = card.getBoundingClientRect(), px = (e.clientX - b.left) / b.width - .5, py = (e.clientY - b.top) / b.height - .5; id.style.setProperty('--ry', (px * 14) + 'deg'); id.style.setProperty('--rx', (-py * 14) + 'deg'); }); card.addEventListener('pointerleave', function () { id.style.setProperty('--ry', '0deg'); id.style.setProperty('--rx', '0deg'); }); }
  }
  function setupChatButtons() {
    $$('[data-open-chat]').forEach(function (b) { b.addEventListener('click', function () { if (window.PortfolioChat) window.PortfolioChat.open(); }); });
    document.addEventListener('keydown', function (e) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (window.PortfolioChat) window.PortfolioChat.toggle(); }
    });
  }


  /* ------------------------------------------------------------------ scroll experience */
  function setupSplit() {
    $$('.sec-title, .contact-title').forEach(function (h) {
      var i = 0;
      (function walk(node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var frag = document.createDocumentFragment();
            n.textContent.split(/(\s+)/).forEach(function (part) {
              if (!part) return;
              if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(' ')); return; }
              var w = document.createElement('span'); w.className = 'sw'; var inner = document.createElement('i'); inner.style.setProperty('--i', i++); inner.textContent = part; w.appendChild(inner); frag.appendChild(w);
            });
            node.replaceChild(frag, n);
          } else if (n.nodeType === 1 && n.tagName !== 'BR') walk(n);
        });
      })(h);
      h.setAttribute('aria-label', h.textContent.replace(/\s+/g, ' ').trim());
    });
  }
  function setupFx() {
    var secs = $$('.section[data-n]'), tl = $('#timeline'), mq = $('#marquees'), lastY = window.scrollY, sk = 0, ticking = false;
    function frame() {
      ticking = false; var vh = window.innerHeight, y = window.scrollY;
      secs.forEach(function (s) { var r = s.getBoundingClientRect(); if (r.bottom < -200 || r.top > vh + 200) return; s.style.setProperty('--wy', (r.top * -.16).toFixed(1) + 'px'); });
      if (tl) {
        var r = tl.getBoundingClientRect(), p = Math.min(1, Math.max(0, (vh * .62 - r.top) / r.height));
        tl.style.setProperty('--tl', (p * 100).toFixed(1) + '%');
        $$('.tl', tl).forEach(function (t) { t.classList.toggle('lit', t.getBoundingClientRect().top < vh * .62); });
      }
      if (mq && !reduce) { sk += ((Math.max(-8, Math.min(8, (y - lastY) * .35))) - sk) * .25; mq.style.setProperty('--sk', (-sk).toFixed(2) + 'deg'); lastY = y; if (Math.abs(sk) > .05) requestAnimationFrame(frame); else { mq.style.setProperty('--sk', '0deg'); } }
    }
    function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
    if (!reduce) window.addEventListener('scroll', onScroll, { passive: true }); else window.addEventListener('scroll', function () { if (tl) frame(); }, { passive: true });
    window.addEventListener('resize', onScroll); frame();
    // magnetic buttons
    if (finePointer && !reduce) $$('[data-magnetic]').forEach(function (b) {
      b.addEventListener('pointermove', function (e) { var r = b.getBoundingClientRect(); b.style.transform = 'translate(' + ((e.clientX - r.left - r.width / 2) * .22) + 'px,' + ((e.clientY - r.top - r.height / 2) * .32) + 'px)'; });
      b.addEventListener('pointerleave', function () { b.style.transform = ''; });
    });
  }

  /* ------------------------------------------------------------------ particle morph band */
  function setupMorph() {
    var box = $('#morph'), cv = $('#morph-canvas'); if (!box || !cv) return;
    var ctx = cv.getContext('2d'), words = ['PYTHON', 'MACHINE LEARNING', 'DATA ANALYSIS', 'FAST API', 'ARTIFICIAL INTELLIGENCE'], wi = 0, W = 0, H = 0, dpr = Math.min(window.devicePixelRatio || 1, 2);
    var targets = [], ps = [], mouse = { x: -9999, y: -9999 }, raf = 0, running = false, timer = 0, cols = ['#5cf2c8', '#8b7bff', '#eef1ff'];
    function sample(word) {
      var off = document.createElement('canvas'), o = off.getContext('2d'); off.width = W; off.height = H;
      var fs = H * .78; o.font = '400 ' + fs + 'px "Archivo Black", Impact, sans-serif'; var w = o.measureText(word).width; if (w > W * .9) { fs *= W * .9 / w; o.font = '400 ' + fs + 'px "Archivo Black", Impact, sans-serif'; }
      o.textAlign = 'center'; o.textBaseline = 'middle'; o.fillStyle = '#fff'; o.fillText(word, W / 2, H / 2 + fs * .04);
      var gap = W < 600 ? 5 : 6, pts, d;
      do { pts = []; d = o.getImageData(0, 0, W, H).data; for (var y = 0; y < H; y += gap) for (var x = 0; x < W; x += gap) if (d[(y * W + x) * 4 + 3] > 140) pts.push([x, y]); gap++; } while (pts.length > 2600);
      return pts;
    }
    function build() {
      W = box.clientWidth; H = box.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      targets = words.map(sample); var n = Math.max.apply(null, targets.map(function (t) { return t.length; }));
      ps = []; for (var i = 0; i < n; i++) ps.push({ x: Math.random() * W, y: Math.random() * H, vx: 0, vy: 0, c: cols[i % 3], tx: 0, ty: 0 });
      assign();
    }
    function assign() {
      var t = targets[wi]; ps.forEach(function (p, i) { var q = t[(i * 7919) % t.length]; p.tx = q[0]; p.ty = q[1]; });
    }
    function next() { wi = (wi + 1) % words.length; assign(); ps.forEach(function (p) { p.vx += (Math.random() - .5) * 9; p.vy += (Math.random() - .5) * 9; }); }
    function step() {
      ctx.clearRect(0, 0, W, H);
      for (var k = 0; k < cols.length; k++) {
        ctx.fillStyle = cols[k]; ctx.beginPath();
        for (var i = k; i < ps.length; i += 3) {
          var p = ps[i], dx = p.x - mouse.x, dy = p.y - mouse.y, d2 = dx * dx + dy * dy;
          if (d2 < 9000) { var f = (1 - d2 / 9000) * 3.2, d = Math.sqrt(d2) || 1; p.vx += dx / d * f; p.vy += dy / d * f; }
          p.vx += (p.tx - p.x) * .045; p.vy += (p.ty - p.y) * .045; p.vx *= .85; p.vy *= .85; p.x += p.vx; p.y += p.vy;
          ctx.rect(p.x, p.y, 2.6, 2.6);
        }
        ctx.fill();
      }
      raf = requestAnimationFrame(step);
    }
    function start() { if (running) return; running = true; step(); timer = setInterval(next, 3000); }
    function stop() { running = false; cancelAnimationFrame(raf); clearInterval(timer); }
    function init() {
      build();
      if (reduce) { wi = words.length - 1; assign(); ps.forEach(function (p) { p.x = p.tx; p.y = p.ty; }); step(); cancelAnimationFrame(raf); return; }
      new IntersectionObserver(function (en) { en[0].isIntersecting ? start() : stop(); }, { threshold: .1 }).observe(box);
    }
    box.addEventListener('pointermove', function (e) { var b = box.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; });
    box.addEventListener('pointerleave', function () { mouse.x = mouse.y = -9999; });
    box.addEventListener('click', function () { if (!reduce) { next(); clearInterval(timer); timer = setInterval(next, 3000); } });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { var was = running; build(); if (reduce) { ps.forEach(function (p) { p.x = p.tx; p.y = p.ty; }); step(); cancelAnimationFrame(raf); } }, 200); });
    (document.fonts && document.fonts.load ? document.fonts.load('40px "Archivo Black"') : Promise.resolve()).then(init, init);
  }

  /* ------------------------------------------------------------------ constellation canvas */
  function setupStars() {
    var cv = $('#stars'), ctx = cv.getContext('2d'), hero = $('#home'), W, H, dpr = Math.min(window.devicePixelRatio || 1, 2), pts = [], mouse = { x: -999, y: -999 }, running = false, raf, shoot = null;
    function size() {
      W = hero.clientWidth; H = hero.clientHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      var n = Math.round(Math.min(120, Math.max(40, W / 13)));
      pts = []; for (var i = 0; i < n; i++) pts.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .22, vy: (Math.random() - .5) * .22, r: Math.random() * 1.4 + .4, c: Math.random() < .5 ? '92,242,200' : (Math.random() < .5 ? '139,123,255' : '238,241,255') });
      if (!running) draw(true);
    }
    function draw(still) {
      ctx.clearRect(0, 0, W, H);
      for (var i = 0; i < pts.length; i++) {
        var p = pts[i];
        if (!still) {
          p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1;
          var dx = p.x - mouse.x, dy = p.y - mouse.y, d = dx * dx + dy * dy; if (d < 16000) { var f = (1 - d / 16000) * .6; p.x += dx * .02 * f * 3; p.y += dy * .02 * f * 3; }
        }
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.2832); ctx.fillStyle = 'rgba(' + p.c + ',.85)'; ctx.fill();
        for (var j = i + 1; j < pts.length; j++) {
          var q = pts[j], ax = p.x - q.x, ay = p.y - q.y, dd = ax * ax + ay * ay;
          if (dd < 11000) { ctx.strokeStyle = 'rgba(139,123,255,' + (.2 * (1 - dd / 11000)) + ')'; ctx.lineWidth = .7; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); }
        }
        var mx = p.x - mouse.x, my = p.y - mouse.y, md = mx * mx + my * my;
        if (md < 26000) { ctx.strokeStyle = 'rgba(92,242,200,' + (.5 * (1 - md / 26000)) + ')'; ctx.lineWidth = .8; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke(); }
      }
      if (!still) {
        if (!shoot && Math.random() < .004) shoot = { x: Math.random() * W * .7, y: Math.random() * H * .35, l: 0 };
        if (shoot) { var g = ctx.createLinearGradient(shoot.x, shoot.y, shoot.x - 90, shoot.y - 40); g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); ctx.strokeStyle = g; ctx.lineWidth = 1.4; ctx.beginPath(); ctx.moveTo(shoot.x, shoot.y); ctx.lineTo(shoot.x - 90, shoot.y - 40); ctx.stroke(); shoot.x += 14; shoot.y += 6; shoot.l++; if (shoot.l > 60) shoot = null; }
        raf = requestAnimationFrame(function () { draw(false); });
      }
    }
    function start() { if (running || reduce) return; running = true; draw(false); }
    function stop() { running = false; cancelAnimationFrame(raf); }
    hero.addEventListener('pointermove', function (e) { var b = cv.getBoundingClientRect(); mouse.x = e.clientX - b.left; mouse.y = e.clientY - b.top; });
    hero.addEventListener('pointerleave', function () { mouse.x = mouse.y = -999; });
    new IntersectionObserver(function (en) { en[0].isIntersecting ? start() : stop(); }, { threshold: 0 }).observe(hero);
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : (hero.getBoundingClientRect().bottom > 0 && start()); });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(size, 150); });
    size();
  }
})();
