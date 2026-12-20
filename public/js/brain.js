/*
 * brain.js — the custom "Surya AI" answer engine.
 *
 * Zero cost, zero API keys, works in the browser AND in Node (same file).
 * It reads the site's own data files (profile / projects / certificates), so when
 * you add a project or certificate, the chatbot automatically knows about it.
 *
 * How it answers any free-text question:
 *   1. Small-talk and safety rules (greetings, thanks, "are you an AI?", off-topic...)
 *   2. Entity detection (projects, skills, certificates) + aspect detection
 *      (tech stack / links / how it works / overview) + conversation memory
 *   3. BM25 retrieval over a knowledge base generated from the data files
 *   4. Honest fallback: says it doesn't know instead of making things up
 *
 * Optional: api/chat.js can hand the same knowledge to any OpenAI-compatible LLM
 * (see README) — but nothing here requires one.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Brain = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* ------------------------------------------------------------------ text utils */
  const STOP = new Set(('a an the is are was were be been am do does did you your yours u ur he she his her him they them their ' +
    'i me my we our of to in on at for with and or but if so as it its this that these those can could would should will shall ' +
    'have has had about please tell say want like just also any some there here what whats which who whom whose how when where ' +
    'why really very much more kindly').split(' '));

  const SYN = {
    number: 'phone', mobile: 'phone', call: 'phone', whatsapp: 'phone', cell: 'phone', dial: 'phone',
    mail: 'email', gmail: 'email', inbox: 'email',
    college: 'education', university: 'education', school: 'education', study: 'education', studying: 'education',
    degree: 'education', cgpa: 'education', btech: 'education', gpa: 'education', graduation: 'education', marks: 'education',
    job: 'experience', jobs: 'experience', worked: 'experience', intern: 'experience', internship: 'experience',
    trainer: 'experience', teaching: 'experience', teach: 'experience', training: 'experience', employment: 'experience', company: 'experience',
    technology: 'skill', technologies: 'skill', tech: 'skill', stack: 'skill', tools: 'skill', expertise: 'skill', good: 'skill',
    cert: 'certificate', certs: 'certificate', certification: 'certificate', certifications: 'certificate', course: 'certificate', courses: 'certificate',
    award: 'achievement', awards: 'achievement', rank: 'achievement', accomplishment: 'achievement', accomplishments: 'achievement',
    cv: 'resume', hire: 'hire', hiring: 'hire',
    built: 'project', made: 'project', created: 'project', develop: 'project', developed: 'project', app: 'project', apps: 'project', portfolio: 'project', work: 'project'
  };

  function stem(w) {
    if (w.length > 5 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 4 && /es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }

  function clean(s) {
    return String(s || '').toLowerCase().replace(/[^a-z0-9+#.\s]/g, ' ').replace(/\.(?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function tokens(s, expand) {
    const out = [];
    clean(s).split(' ').forEach(function (w) {
      if (!w || STOP.has(w)) return;
      const st = stem(w);
      out.push(st);
      if (expand && SYN[w]) SYN[w].split(' ').forEach(function (x) { out.push(stem(x)); });
    });
    return out;
  }

  function pick(arr, seed) {
    return arr[Math.floor((seed != null ? seed : Math.random()) * arr.length) % arr.length];
  }

  function listJoin(items, conj) {
    conj = conj || 'and';
    if (items.length <= 1) return items.join('');
    if (items.length === 2) return items[0] + ' ' + conj + ' ' + items[1];
    return items.slice(0, -1).join(', ') + ', ' + conj + ' ' + items[items.length - 1];
  }

  function hasTerm(text, term) {
    const t = ' ' + text + ' ';
    const re = new RegExp('(?:^|[^a-z0-9+#.])' + term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![a-z0-9+#])', 'i');
    return re.test(t);
  }

  /* ------------------------------------------------------------------ builder */
  function create(data) {
    const profile = data.profile || {};
    const projects = (data.projects || []).slice();
    const certs = data.certificates || [];
    const A = profile.answers || {};
    const firstName = profile.shortName || (profile.name || 'Surya').split(' ')[0];

    const contactLine = function () {
      const bits = [];
      if (profile.email) bits.push('email **' + profile.email + '**');
      if (profile.phone) bits.push('phone / WhatsApp **' + profile.phone + '**');
      return listJoin(bits);
    };
    const linksLine = function () {
      const l = profile.links || {};
      const bits = [];
      if (l.github) bits.push('[GitHub](' + l.github + ')');
      if (l.linkedin) bits.push('[LinkedIn](' + l.linkedin + ')');
      if (l.leetcode) bits.push('[LeetCode](' + l.leetcode + ')');
      return listJoin(bits);
    };
    const unknown = function (what) {
      return pick([
        "I haven't shared " + what + " on this portfolio, and I'd rather not guess. ",
        "That's not something I've put in my notes (" + what + "), so I won't make it up. "
      ]) + 'You can ask me directly: ' + contactLine() + '.';
    };

    /* ---------- project model ---------- */
    const GENERIC = new Set(['system', 'platform', 'project', 'application', 'maker', 'builder', 'prediction', 'analysis', 'tool']);
    projects.forEach(function (p) {
      const al = new Set();
      (p.aliases || []).forEach(function (a) { al.add(clean(a)); });
      al.add(clean(p.name)); al.add(clean(p.id.replace(/-/g, ' ')));
      clean(p.name).split(' ').forEach(function (w) { if (w.length >= 5 && !GENERIC.has(w)) al.add(w); });
      p._aliases = Array.from(al).filter(Boolean).sort(function (a, b) { return b.length - a.length; });
      p._text = clean([p.name, p.kicker, p.category, p.description, (p.stack || []).join(' '), (p.highlights || []).join(' ')].join(' '));
    });
    const featured = projects.filter(function (p) { return p.featured; });
    const topCerts = function () { const f = certs.filter(function (c) { return c.featured; }); return (f.length ? f : certs).slice(0, 3); };

    function projectsIn(text) {
      const found = [];
      projects.forEach(function (p) {
        for (let i = 0; i < p._aliases.length; i++) {
          if (hasTerm(text, p._aliases[i])) { found.push(p); break; }
        }
      });
      return found;
    }

    const linkMd = function (p) {
      const bits = [];
      if (p.live) bits.push('[Live demo](' + p.live + ')');
      if (p.github) bits.push('[GitHub repo](' + p.github + ')');
      return bits.join(' · ');
    };

    const projOverview = function (p) {
      return '**' + p.name + '** (' + p.kicker + ')' + (p.status ? ' · ' + p.status : '') + '\n' + p.description +
        '\n\n**Built with:** ' + (p.stack || []).join(', ') + '.' + (linkMd(p) ? '\n' + linkMd(p) : '');
    };
    const projStack = function (p) {
      return 'For **' + p.name + '** I used ' + listJoin(p.stack || []) + '.' + (linkMd(p) ? '\n' + linkMd(p) : '');
    };
    const projHow = function (p) {
      return 'Here is how **' + p.name + '** works and what makes it interesting:\n' +
        (p.highlights || []).map(function (h) { return '- ' + h; }).join('\n') + (linkMd(p) ? '\n\n' + linkMd(p) : '');
    };
    const projLinks = function (p) {
      if (!linkMd(p)) return 'I haven\'t published links for **' + p.name + '** yet.';
      return 'Here is **' + p.name + '**:\n' + linkMd(p);
    };
    const projectList = function (arr) {
      return arr.map(function (p) { return '- **' + p.name + '**: ' + p.kicker + (p.status ? ' (' + p.status + ')' : ''); }).join('\n');
    };

    /* ---------- skill model ---------- */
    const skillDict = {};     // canonical lower -> {name, group}
    const ALIAS = {
      js: 'javascript', node: 'node.js', nodejs: 'node.js', 'node js': 'node.js', reactjs: 'react', 'react.js': 'react', nextjs: 'next.js', 'next js': 'next.js',
      ml: 'machine learning', dsa: 'data structures & algorithms', 'data structures': 'data structures & algorithms', algorithms: 'data structures & algorithms',
      sklearn: 'scikit-learn', 'scikit learn': 'scikit-learn', scikit: 'scikit-learn', powerbi: 'power bi', 'power-bi': 'power bi', cpp: 'c++', 'c plus plus': 'c++',
      py: 'python', tailwind: 'tailwind css', tailwindcss: 'tailwind css', 'rest api': 'rest apis', rest: 'rest apis', api: 'rest apis', apis: 'rest apis',
      html5: 'html', css3: 'css', jupyter: 'jupyter notebook', 'jupyter notebooks': 'jupyter notebook', seaborn: 'seaborn', 'data viz': 'data visualization',
      visualization: 'data visualization', visualisation: 'data visualization', 'anomaly detection': 'anomaly detection', 'computer vision': 'opencv', cv2: 'opencv',
      'data science': 'data analysis', analytics: 'data analysis', 'deep learning': 'deep learning', 'generative ai': 'gen ai', genai: 'gen ai', 'gen ai': 'gen ai',
      ai: 'ai', llm: 'ai', llms: 'ai', claude: 'claude api', openai: 'openai', chatgpt: 'openai', gpt: 'openai', 'full stack': 'full-stack', fullstack: 'full-stack', 'full-stack': 'full-stack',
      frontend: 'frontend', 'front end': 'frontend', backend: 'backend', 'back end': 'backend', github: 'github', git: 'git', nlp: 'nlp', 'natural language processing': 'nlp'
    };
    (profile.skills || []).forEach(function (g) {
      (g.items || []).forEach(function (it) { skillDict[it.toLowerCase()] = { name: it, group: g.group }; });
    });
    projects.forEach(function (p) {
      (p.stack || []).forEach(function (it) { if (!skillDict[it.toLowerCase()]) skillDict[it.toLowerCase()] = { name: it, group: 'Used in projects' }; });
    });
    ['openai', 'ai', 'gen ai', 'nlp', 'full-stack', 'frontend', 'backend'].forEach(function (k) {
      if (!skillDict[k]) skillDict[k] = { name: { ai: 'AI', 'gen ai': 'Generative AI tools', nlp: 'NLP', 'full-stack': 'Full-stack development', frontend: 'Frontend', backend: 'Backend', openai: 'OpenAI APIs' }[k], group: 'Areas', virtual: true };
    });
    const skillKeys = Object.keys(skillDict).concat(Object.keys(ALIAS)).sort(function (a, b) { return b.length - a.length; });

    function skillsIn(text) {
      const found = [];
      skillKeys.forEach(function (k) {
        if (k.length < 2) return;
        if (hasTerm(text, k)) {
          const canon = ALIAS[k] || k;
          if (found.indexOf(canon) === -1) found.push(canon);
        }
      });
      // drop sub-terms swallowed by longer ones (e.g. "java" inside "javascript" is already handled by boundaries)
      return found;
    }

    function skillAnswer(canon) {
      const entry = skillDict[canon];
      const used = projects.filter(function (p) {
        return (p.stack || []).some(function (s) { return s.toLowerCase() === canon || s.toLowerCase().indexOf(canon) !== -1; }) || (canon.length > 3 && p._text.indexOf(canon) !== -1);
      });
      const expText = clean(JSON.stringify(profile.experience || []));
      const teaches = canon.length > 2 && expText.indexOf(canon) !== -1;
      const certHits = certs.filter(function (c) { return clean(c.title).indexOf(canon) !== -1; });
      const name = entry ? entry.name : canon;
      if (!entry && !used.length && !teaches && !certHits.length) return null;
      const parts = [];
      parts.push('Yes, **' + name + '** is part of what I work with' + (entry && !entry.virtual && entry.group !== 'Used in projects' ? ' (' + entry.group + ')' : '') + '.');
      if (used.length) parts.push('I\'ve used it in ' + listJoin(used.map(function (p) { return '**' + p.name + '**'; })) + '.');
      if (teaches) parts.push('I also teach it in my online trainer role.');
      if (certHits.length && canon !== 'ai' && canon !== 'gen ai') parts.push('Certificate: ' + listJoin(certHits.map(function (c) { return c.title + ' (' + c.issuer + ')'; })) + '.');
      if (canon === 'java') parts.push('I scored **99/100** in NPTEL Programming in Java, in the top 2% nationwide.');
      if (canon === 'data structures & algorithms') parts.push('I\'ve solved **100+** problems on LeetCode.');
      if (canon === 'python') parts.push('It\'s my main language.');
      if (canon === 'ai' || canon === 'gen ai') parts.push('I hold the IBM AI Fundamentals and Nasscom Gen AI Tools certificates. COSMOS has an optional Claude layer that only polishes wording, and Hackathon Team Maker explains each team it forms in plain language.');
      return parts.join(' ');
    }

    /* ---------- knowledge facts for retrieval ---------- */
    const facts = [];
    function F(id, topic, kw, text, suggest, extra) {
      facts.push(Object.assign({ id: id, topic: topic, kw: kw, text: text, suggest: suggest || [] }, extra || {}));
    }

    const skillsText = (profile.skills || []).map(function (g) { return '- **' + g.group + ':** ' + g.items.join(', '); }).join('\n');
    const edu = profile.education || {};
    const trainer = (profile.experience || [])[0];

    const identityText = "I'm **" + profile.name + "**, an aspiring " + (profile.title || 'software engineer') + ". " + profile.about + "\n\nRight now I'm " + (profile.status || 'looking for opportunities').toLowerCase() + ".";
    F('identity', 'identity', 'who yourself introduce introduction about background name surya deep roy tell me about you profile', identityText, ['What projects have you built?', 'What are your skills?', 'How can I contact you?']);
    F('education', 'education', 'education qualification qualifications highest college university degree btech b.tech cgpa gpa percentage marks class 12 10 xii x board school graduate graduation year semester study studying asansol engineering college cse', 'I\'m pursuing a **' + edu.degree + '** at **' + edu.school + '** (' + edu.place + '), ' + edu.period + '. My CGPA is **' + edu.cgpa + '**; I scored ' + edu.classXII + ' in Class XII and ' + edu.classX + ' in Class X.', ['Tell me about your experience', 'What certificates do you have?']);
    F('location', 'location', 'location where live from city state country based reside address hometown asansol west bengal india', 'I\'m based in **' + profile.location + '**.', ['How can I contact you?', 'Are you open to remote work?']);
    F('contact', 'contact', 'contact reach touch email phone number mobile whatsapp call message connect social linkedin github links address hire talk', 'You can reach me by ' + contactLine() + '. Find me on ' + linksLine() + ', or use the contact form at the bottom of this page. It comes straight to my inbox.', ['Can I download your resume?', 'Are you available for internships?']);
    F('availability', 'availability', 'available availability looking open internship opportunity entry level job hire hiring join notice period start when role position fresher full time part time seeking', A.availability || (profile.status + '.'), ['Why should I hire you?', 'What are your skills?', 'How can I contact you?']);
    F('goals', 'goals', 'goal goals future plan plans ambition dream career aim aspire vision want to become five years', A.goals || unknown('my goals'), ['What projects have you built?', 'What are your strengths?']);
    F('strengths', 'strengths', 'strength strengths best good at superpower unique special quality qualities forte', A.strengths || unknown('my strengths'), ['Why should I hire you?', 'Tell me about your experience']);
    F('weaknesses', 'weaknesses', 'weakness weaknesses flaw improve improvement bad at struggle', A.weaknesses || unknown('my weaknesses'), ['What are your strengths?']);
    F('hobbies', 'hobbies', 'hobby hobbies interest interests free time fun leisure passion outside coding music movies sports travel', A.hobbies || unknown('my hobbies'), ['What are your skills?']);
    F('spoken', 'languages-spoken', 'speak spoken language languages fluent english hindi bengali bangla communication', A.languages || ('I work in **' + listJoin(((profile.skills || [])[0] || { items: [] }).items) + '** as programming languages. ' + 'I haven\'t listed spoken languages here, but I run live online sessions for students, so communication is something I practise regularly.'), ['Tell me about your experience']);
    F('relocation', 'relocation', 'relocate relocation remote onsite on-site hybrid work from home shift move city', A.relocation || unknown('my relocation / remote preferences'), ['How can I contact you?']);
    F('salary', 'salary', 'salary stipend ctc pay compensation expectation expected package money rate', A.salary || unknown('a salary or stipend expectation'), ['How can I contact you?']);
    F('story', 'story', 'story journey how started start coding why software engineering inspiration motivated passion origin begin', A.story || ("I don't have my full origin story written here, but the short version is in what I build: " + profile.about + ' If you want the longer story, just ask me directly: ' + contactLine() + '.'), ['What projects have you built?']);
    if (trainer) {
      F('experience', 'experience', 'experience work job internship trainer training teach teaching teacher students rb web solution online batches mentor employment company role current currently doing now', "I'm currently an **" + trainer.role + "** at **" + trainer.org + "** (" + trainer.period + ", " + trainer.type + "). " + trainer.points.join(' '), ['What are your skills?', 'What projects have you built?']);
    }
    F('skills', 'skills', 'skills skill technologies tech stack tools languages know good expertise proficient capable toolkit frameworks libraries', 'Here is my toolkit:\n' + skillsText, ['Do you know React?', 'Tell me about your ML work', 'What projects have you built?']);
    (profile.skills || []).forEach(function (g) {
      F('skills-' + g.group, 'skills', g.group.toLowerCase() + ' ' + g.items.join(' ').toLowerCase(), 'My **' + g.group.toLowerCase() + '** skills: ' + g.items.join(', ') + '.', ['What projects have you built?']);
    });
    F('projects', 'projects', 'projects project built made created portfolio work showcase apps applications products list all what have you built', 'Here is what I\'ve built so far (all are on this page, with live demos and GitHub links):\n' + projectList(projects) + '\n\nAsk me about any of them for details.', projects.slice(0, 3).map(function (p) { return 'Tell me about ' + p.name; }));
    projects.forEach(function (p) {
      F('proj-' + p.id, 'project', p._text, projOverview(p), ['Show me the tech stack', 'Where can I see it live?', 'What other projects do you have?'], { project: p.id, hay: (p.highlights || []).join(' ') });
    });
    F('certs', 'certificates', 'certificate certificates certification certifications courses course credential badge nptel google coursera ibm nasscom credly', 'I hold ' + certs.length + ' certificates. My top picks for Python, data and AI roles: ' + topCerts().map(function (c) { return c.title + ' (' + c.issuer + ')'; }).join(', ') + '.\n\nAll of them:\n' + certs.map(function (c) { return '- **' + c.title + '**: ' + c.issuer + (c.score ? ' (' + c.score + ')' : '') + ', ' + c.date; }).join('\n') + '\n\nOpen **More certificates** in the Certificates section to see every PDF.', ['What are your achievements?', 'Do you know Java?']);
    certs.forEach(function (c) {
      F('cert-' + c.id, 'certificate', clean(c.title + ' ' + c.issuer + ' ' + c.date), '**' + c.title + '**, ' + c.issuer + ', ' + c.date + (c.score ? ', score **' + c.score + '**' : '') + (c.note ? ' (' + c.note + ')' : '') + '.' + (c.verify ? ' [Verify it here](' + c.verify + ').' : '') + ' The PDF is in the Certifications section.', ['What other certificates do you have?'], { cert: c.id });
    });
    F('achievements', 'achievements', 'achievement achievements award awards rank top accomplishment proud leetcode nptel topper highlight recognition score', 'My highlights:\n' + (profile.achievements || []).map(function (a) { return '- **' + a.value + '**: ' + a.detail; }).join('\n'), ['What certificates do you have?', 'What projects have you built?']);
    F('resume', 'resume', 'resume cv curriculum vitae download pdf biodata', 'You can download my resume with the **Download Resume** button at the top of this page, or directly here: [Surya_Deep_Roy_Resume.pdf](' + profile.resume + ').', ['How can I contact you?', 'Are you available for internships?']);
    F('hire', 'hire', 'hire different unique special stand out why should we hire you choose pick select convince pitch fit candidate worth benefit offer bring value', 'Here is why I think I\'d be a good fit:\n- I ship end to end: **' + projects.filter(function (p) { return p.status === 'Live'; }).length + ' live projects** across ML, NLP and full-stack, each with a GitHub repo.\n- I care about trustworthy AI. COSMOS refuses to conclude below a 0.45 confidence floor instead of guessing.\n- I teach data analysis, ML and web development to live online batches, so I can explain what I build.\n- Solid fundamentals: 100+ LeetCode problems and 99/100 in NPTEL Java.\n- Credentials you can check: ' + topCerts().map(function (c) { return c.title; }).join(', ') + '.\n\nTo talk, reach me at ' + contactLine() + '.', ['Show me your best project', 'How can I contact you?']);
    F('portfolio-meta', 'meta', 'website portfolio site built how made tech stack technology this page framework design chatbot made created develop', "This portfolio is hand-built (plain HTML, CSS and JavaScript, no template), with a Node backend for the contact form. The chatbot you're talking to runs on a custom answer engine I wrote, so it costs nothing to run and replies instantly. Projects and certificates are loaded from data files, so adding new ones is a one-file change.", ['Tell me about COSMOS', 'How can I contact you?']);
    F('about-bot', 'meta', 'chatbot bot assistant ai twin how do you work who made you model llm gpt chatgpt claude trained real human', "I'm an AI assistant living on Surya's portfolio. I answer in his voice, strictly from the information he gave me: resume, projects and certificates. I'm not a human and I'm not ChatGPT; I run on a custom engine written for this site. If I don't know something I'll say so and point you to his email or phone.", ['What projects have you built?', 'How can I contact you?']);

    /* ---------- BM25 index ---------- */
    const docs = facts.map(function (f) {
      const kwTok = tokens(f.kw, true);
      const body = tokens(f.text + ' ' + (f.hay || ''), false);
      return { f: f, tf: (function () { const m = {}; kwTok.concat(kwTok, kwTok, body).forEach(function (t) { m[t] = (m[t] || 0) + 1; }); return m; })(), len: kwTok.length * 3 + body.length };
    });
    const avgLen = docs.reduce(function (s, d) { return s + d.len; }, 0) / docs.length;
    const df = {};
    docs.forEach(function (d) { Object.keys(d.tf).forEach(function (t) { df[t] = (df[t] || 0) + 1; }); });
    const N = docs.length;

    function search(query, k, projectBias) {
      const q = tokens(query, true);
      if (!q.length) return [];
      const k1 = 1.4, b = 0.7;
      const scored = docs.map(function (d) {
        let s = 0;
        q.forEach(function (t) {
          const tf = d.tf[t]; if (!tf) return;
          const idf = Math.log(1 + (N - df[t] + 0.5) / (df[t] + 0.5));
          s += idf * (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * d.len / avgLen));
        });
        if (projectBias && d.f.project) s *= projectBias;   // project facts are down-weighted unless a project was named
        return { f: d.f, score: s };
      }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
      return scored.slice(0, k || 3);
    }

    /* ================================================================
     * v3 "smart layer": typo + Hinglish tolerance, role-fit engine, certificate / education /
     * trainer / availability intents, honest soft-skill answers, compound questions.
     * Everything is computed from the JSON data files, so it stays correct when the data changes.
     * ================================================================ */
    const COMMON = new Set(('make take tell team test time tool work used uses like best first last more some this that with from have what when where which will your about made need needs want wants give show full free fine find kind just look live long main many most much must name next nice once only open over part plan real rest role same self send side site soon sort sure talk than them then they true turn type user very view wait well were whom wide wish word year zone able also area back base body book both call came care case city code come cost data date days deal deep does done down each easy else even ever face fact feel file fill form four good grow half hand hard head hear help here high hold home hope hour idea into item keep know land late lead left less life line list loss lost love mind miss mode move near note pass path pick plus post push rate read rule safe save seen sell ship sign size slow spot step stop such task term text thus told took town tree trip tune vary want warm ways week west wild wind wire wood worn zero skills skill').split(' '));
    const VOCAB = new Set();
    const addV = function (s) { clean(s).split(' ').forEach(function (w) { if (w.length >= 4 && /^[a-z]+$/.test(w)) VOCAB.add(w); }); };
    addV('projects project certificate certificates certification certifications experience education skills contact resume hire hiring available availability internship internships portfolio linkedin github email phone number achievements achievement strengths strength weaknesses weakness hobbies salary location graduate graduation college university trainer teaching students analyst developer engineer scientist frontend backend database verify latest recent best tell about built made create technologies technology framework language languages python javascript react docker machine learning intelligence artificial analysis visualization algorithms structures leetcode nptel coursera google credly nasscom score marks percentage company roles fresher remote relocate immediately notice stipend compensation expected deployed demo source repository stack tools libraries freelance qualification cgpa');
    (profile.skills || []).forEach(function (g) { addV(g.group); (g.items || []).forEach(addV); });
    projects.forEach(function (p) { addV(p.name + ' ' + (p.stack || []).join(' ') + ' ' + (p.aliases || []).join(' ') + ' ' + p.category); });
    certs.forEach(function (c) { addV(c.title + ' ' + c.issuer); });
    const VOCAB_LIST = Array.from(VOCAB);
    function osa(a, b, max) {
      if (Math.abs(a.length - b.length) > max) return max + 1;
      const d = []; for (let i = 0; i <= a.length; i++) d[i] = [i]; for (let j = 1; j <= b.length; j++) d[0][j] = j;
      for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
      return d[a.length][b.length];
    }
    function fixWord(w) {
      if (w.length < 5 || !/^[a-z]+$/.test(w) || VOCAB.has(w) || COMMON.has(w) || STOP.has(w) || SYN[w] || ALIAS[w]) return w;
      const max = w.length >= 8 ? 2 : 1; let best = null, bd = 9;
      for (let i = 0; i < VOCAB_LIST.length; i++) {
        const v = VOCAB_LIST[i]; if (v[0] !== w[0]) continue;
        const d = osa(w, v, max); if (d < bd) { bd = d; best = v; }
      }
      return best && bd <= max ? best : w;
    }
    const SLANG = { u: 'you', ur: 'your', r: 'are', pls: 'please', plz: 'please', abt: 'about', wat: 'what', wht: 'what', hw: 'how', proj: 'project', projs: 'projects', exp: 'experience', edu: 'education', uni: 'university', dev: 'developer', devs: 'developers', sde: 'software engineer', yrs: 'years', yr: 'year', info: 'information', msg: 'message', thx: 'thanks', cuz: 'because' };
    const PHRASES = [
      [/\b(kya karte ho|kya karta hai|aap kya karte hain|kya kaam karte ho)\b/g, 'what do you do'],
      [/\b(tumhara|aapka|apka|tera) naam\b/g, 'your name'],
      [/\b(kaun ho|kon ho|aap kaun ho)\b/g, 'who are you'],
      [/\b(kahan rehte ho|kaha rehte ho|kahan se ho|kaha se ho)\b/g, 'where do you live'],
      [/\b(kya banaya|kaun se projects? banaye|konse projects? banaye)\b/g, 'what projects have you built'],
      [/\bapne (baare|bare) mein\b/g, 'tell me about yourself'],
      [/\b(salary kitni|kitni salary)\b/g, 'salary expectation']
    ];
    function normalize(t) {
      PHRASES.forEach(function (p) { t = t.replace(p[0], p[1]); });
      return t.split(' ').map(function (w) { return SLANG[w] ? SLANG[w] : fixWord(w); }).join(' ');
    }

    /* ---------- helpers over the data ---------- */
    const byFact = function (id) { return facts.filter(function (f) { return f.id === id; })[0]; };
    const liveProjects = projects.filter(function (p) { return /live/i.test(p.status || ''); });
    const sentence1 = function (s, max) { s = String(s || '').split(/(?<=[.!?])\s/)[0]; return s.length > (max || 150) ? s.slice(0, (max || 150) - 1).replace(/\s+\S*$/, '') + '…' : s; };
    const hits = function (text, kws) { return kws.filter(function (k) { return hasTerm(text, clean(k)); }); };
    const certLine = function (c) { return '**' + c.title + '** (' + c.issuer + (c.score ? ', ' + c.score : '') + ', ' + c.date + ')'; };
    const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const dateVal = function (c) {
      const s = String(c.date || '').toLowerCase(), ys = s.match(/20\d\d/g) || [], ms = (s.match(/jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/g) || []);
      return (ys.length ? +ys[ys.length - 1] : 0) * 12 + (ms.length ? MONTHS.indexOf(ms[ms.length - 1]) : 0);
    };
    const trainerObj = (profile.experience || [])[0];
    const batchAch = (profile.achievements || []).filter(function (a) { return /students/i.test(a.label); })[0];
    const yearWord = (String(profile.summary || '').match(/^(\w+)-year/i) || [])[1];
    const gradYear = (String(edu.period || '').match(/(\d{4})\D+(\d{4})/) || [])[2];
    const TQ = { projects: 'What projects have you built?', skills: 'What are your skills?', experience: 'Tell me about your experience', education: 'Tell me about your education', certificates: 'What are your top certificates?', contact: 'How can I contact you?', achievements: 'What are your achievements?', hire: 'Why should I hire you?', availability: 'Are you available for internships?', resume: 'Can I download your resume?', identity: 'Tell me about yourself', project: 'What projects have you built?' };

    const ROLES = [
      { id: 'data-analyst', label: 'Data Analyst', rx: /\bdata (analyst|analytics|analysis)\b|\bbusiness (analyst|intelligence)\b|\bbi (developer|analyst)\b|\banalyst\b/, kw: ['pandas', 'numpy', 'matplotlib', 'seaborn', 'power bi', 'excel', 'sql', 'data analysis', 'data visualization', 'jupyter notebook', 'recharts'] },
      { id: 'ml', label: 'Machine Learning / AI', rx: /\b(machine learning|ml|ai|artificial intelligence|deep learning|data science) (engineer|developer|intern|internship|role|job|position|researcher|scientist)\b|\bdata scientist\b|\bdata science\b|\bai engineer\b|\bml engineer\b/, kw: ['machine learning', 'scikit-learn', 'numpy', 'pandas', 'opencv', 'anomaly detection', 'random forest', 'tf-idf', 'sentiment', 'joblib', 'claude api'] },
      { id: 'python', label: 'Python / Backend Developer', rx: /\bpython (developer|dev|engineer|intern|internship|role|job|position)\b|\bbackend (developer|engineer|dev|role|intern|internship)\b|\bback end (developer|engineer|dev)\b|\bapi developer\b/, kw: ['python', 'fastapi', 'flask', 'rest apis', 'sqlite', 'mysql', 'node.js', 'express', 'docker'] },
      { id: 'fullstack', label: 'Full-Stack / Web Developer', rx: /\bfull stack\b|\bfullstack\b|\bweb (developer|dev|development)\b|\bfrontend (developer|engineer|dev)\b|\bfront end (developer|engineer|dev)\b|\breact (developer|dev|engineer)\b/, kw: ['react', 'next.js', 'fastapi', 'node.js', 'html', 'css', 'javascript', 'vite', 'tailwind css', 'typescript', 'express'] },
      { id: 'swe', label: 'Software Engineer', rx: /\bsoftware (engineer|developer|dev|engineering|intern)\b|\bsde\b|\bswe\b|\bprogrammer\b|\bdeveloper\b|\bengineer\b/, kw: ['data structures algorithms', 'python', 'java', 'c++', 'git', 'rest apis', 'sqlite'] },
      { id: 'trainer', label: 'Trainer / Instructor', rx: /\b(trainer|instructor|tutor|teaching role|mentor)\b/, kw: ['pandas', 'power bi', 'excel', 'react', 'python', 'scikit-learn', 'html', 'css'] }
    ];
    const roleIn = function (t) { for (let i = 0; i < ROLES.length; i++) if (ROLES[i].rx.test(t)) return ROLES[i]; return null; };
    function roleAnswer(role, focus) {
      const ps = projects.map(function (p) { return { p: p, h: hits(p._text, role.kw).length }; }).filter(function (x) { return x.h > 0; }).sort(function (a, b) { return b.h - a.h; }).slice(0, focus === 'projects' ? 3 : 2);
      const cs = certs.map(function (c) { const k = hits(clean(c.title + ' ' + c.issuer), role.kw).length; return { c: c, k: k, h: k + (c.featured ? 0.5 : 0) }; }).filter(function (x) { return x.k > 0; }).sort(function (a, b) { return b.h - a.h; }).slice(0, 2);
      const sk = role.kw.filter(function (k) { return skillDict[k]; }).map(function (k) { return skillDict[k].name; });
      const expText = clean(JSON.stringify(profile.experience || []));
      const teach = role.kw.filter(function (k) { return skillDict[k] && expText.indexOf(clean(k)) !== -1; }).map(function (k) { return skillDict[k].name; });
      const lines = [];
      const pLine = ps.length ? '- **Projects:** ' + ps.map(function (x) { return '**' + x.p.name + '** (' + x.p.kicker + ')'; }).join('; ') : '';
      const sLine = sk.length ? '- **Skills:** ' + listJoin(sk.slice(0, 8)) : '';
      const cLine = cs.length ? '- **Certificates:** ' + listJoin(cs.map(function (x) { return certLine(x.c); })) : '';
      const tLine = trainerObj && teach.length ? '- **Teaching:** as an ' + trainerObj.role + ' at ' + trainerObj.org + ' I teach live batches using ' + listJoin(teach.slice(0, 5)) + '.' : '';
      (focus === 'projects' ? [pLine, sLine, cLine, tLine] : [sLine, pLine, cLine, tLine]).forEach(function (l) { if (l) lines.push(l); });
      if (!lines.length) return null;
      return 'For a **' + role.label + '** role, this is the evidence I can point to:\n' + lines.join('\n') + '\n\nTo be upfront: I\'m a ' + (yearWord ? yearWord.toLowerCase() + '-year ' : '') + 'student looking for an internship or entry-level role, so I\'m strongest as someone who learns fast and ships real work. If it sounds like a fit, reach me at ' + contactLine() + '.';
    }

    const TOPICS = [
      { rx: /\b(machine learning|ml|ai|artificial intelligence|predict\w*|data science)\b/, label: 'machine learning and AI', kw: ['machine learning', 'scikit-learn', 'random forest', 'tf-idf', 'anomaly detection', 'sentiment', 'opencv', 'predict', 'probabilistic', 'claude api'] },
      { rx: /\b(nlp|natural language|sentiment|text analysis|moderation)\b/, label: 'NLP', kw: ['nlp', 'sentiment', 'tf-idf', 'moderation', 'lexicon', 'language'] },
      { rx: /\b(data analysis|analytics|data visualization|dashboards?|charts?)\b/, label: 'data analysis and visualization', kw: ['pandas', 'matplotlib', 'seaborn', 'recharts', 'analytics', 'dashboard', 'chart', 'analysis', 'visualization'] },
      { rx: /\b(full stack|web app|web application|website|frontend|front end|backend|back end|apis?)\b/, label: 'full-stack web development', kw: ['react', 'next.js', 'fastapi', 'flask', 'node.js', 'express', 'vite', 'rest api', 'dashboard'] }
    ];

    function smart(t, raw, ctx, mp) {
      const has = function (re) { return re.test(t); };
      const lastP = ctx.lastProject ? projects.filter(function (p) { return p.id === ctx.lastProject; })[0] : null;
      const target = mp.length ? mp[0] : (lastP && has(/\b(it|its|that|this)\b/) ? lastP : null);

      // short self-introduction
      if (has(/\b(yourself|about you|introduce|introduction|pitch|who are you)\b/) && has(/\b(short|brief|quick|quickly|two lines|2 lines|one line|1 line|few words|few lines|summary|elevator|30 seconds|nutshell|tldr)\b/)) {
        const names = liveProjects.slice(0, 3).map(function (p) { return p.name; });
        return reply('I\'m **' + profile.name + '**, ' + (yearWord ? 'a ' + yearWord.toLowerCase() + '-year' : 'a') + ' Computer Science student at ' + edu.school + '. I build Python, ML and full-stack products (**' + liveProjects.length + ' live projects**, including ' + listJoin(names) + ')' + (batchAch ? ', teach live online batches of ' + batchAch.value + ' students' : '') + ', and I\'m ' + String(profile.status || 'open to opportunities').toLowerCase() + '.', 'identity', ['Why should I hire you?', 'What projects have you built?', 'How can I contact you?']);
      }

      // "what do you do" / plain project-list questions (incl. typos like "projcts u made")
      if (!mp.length && has(/^(what do you do|what you do|what do you do for (a )?(living|work)|what is your work)$/)) return reply(byFact('identity').text, 'identity', START);
      if (!mp.length && has(/\b(projects?|apps?|applications?)\b/) && has(/\b(you|your)\b/) && has(/\b(made|built|build|created|developed|done|have|show|list|did|worked|make)\b/) && !has(/\b(website|portfolio|site|chatbot|bot|this page)\b/) && !TOPICS.some(function (x) { return x.rx.test(t); }) && !skillsIn(t).length && !has(/\b(how many|best|latest|newest|recent|live|deployed)\b/)) {
        return reply(byFact('projects').text, 'projects', projects.slice(0, 3).map(function (p) { return 'Tell me about ' + p.name; }));
      }

      // certificates
      if (!mp.length && has(/\b(certificate|certification|credential|badge|course)\w*\b/)) {
        const role = roleIn(t);
        if (has(/\bhow many\b|\bnumber of\b|\bcount\b/)) {
          const prov = {}; certs.forEach(function (c) { const k = c.provider || String(c.issuer).split('·')[0].trim(); prov[k] = (prov[k] || 0) + 1; });
          return reply('I hold **' + certs.length + ' certificates**: ' + listJoin(Object.keys(prov).map(function (k) { return prov[k] + ' from ' + k; })) + '. My top three are highlighted on the page, and **More certificates** opens all of them.', 'certificates', ['Which certificates are your best?', 'Can I verify them?']);
        }
        if (has(/\b(latest|newest|recent|recently|last)\b/)) {
          const c = certs.slice().sort(function (a, b) { return dateVal(b) - dateVal(a); })[0];
          return reply('My most recent certificate is ' + certLine(c) + '.' + (c.verify ? ' [Verify it here](' + c.verify + ').' : ''), 'certificates', ['Which certificates are your best?']);
        }
        if (has(/\b(best|top|strongest|most|important|valuable|impressive|highlight\w*|recommend\w*|favou?rite|main|key|relevant)\b/) || role) {
          let list = topCerts(), why = true;
          if (role) {
            const rs = certs.map(function (c) { const k = hits(clean(c.title + ' ' + c.issuer), role.kw).length; return { c: c, k: k, h: k + (c.featured ? .5 : 0) }; }).filter(function (x) { return x.k > 0; }).sort(function (a, b) { return b.h - a.h; }).slice(0, 3);
            if (rs.length) list = rs.map(function (x) { return x.c; });
          }
          return reply('The certificates I\'d point a recruiter to' + (role ? ' for a ' + role.label + ' role' : ' for Python, data and AI roles') + ':\n' + list.map(function (c) { return '- ' + certLine(c) + (why && c.why ? ': ' + c.why : ''); }).join('\n') + '\n\nThe full set of ' + certs.length + ' is under **More certificates** in the Certificates section.', 'certificates', ['Can I verify them?', 'What are your achievements?', 'What projects have you built?']);
        }
        if (has(/\b(highest|score|scored|marks|percentage|grade)\b/)) {
          const sc = certs.filter(function (c) { return c.score; }).sort(function (a, b) { return parseFloat(b.score) - parseFloat(a.score); });
          if (sc.length) return reply('My highest certificate score is **' + sc[0].score + '** in ' + sc[0].title + ' (' + sc[0].issuer + ')' + (sc[0].note ? ', ' + sc[0].note.toLowerCase() : '') + '.' + (sc[1] ? ' Next is ' + sc[1].score + ' in ' + sc[1].title + '.' : ''), 'certificates', ['Which certificates are your best?']);
        }
        if (has(/\b(verify|verified|verifiable|genuine|real|proof|authentic|check|valid)\w*\b/) && !has(/\b(nptel|google|ibm|nasscom|coursera|credly|java|python|management|gen ai|genai|skillsbuild)\b/)) {
          const v = certs.filter(function (c) { return c.verify; });
          return reply('You can verify these online:\n' + v.map(function (c) { return '- ' + c.title + ': [verify](' + c.verify + ')'; }).join('\n') + '\n\nEvery certificate also has its original PDF in the Certificates section' + (certs.length > v.length ? ' (the NPTEL and Nasscom ones are PDF only)' : '') + '.', 'certificates', ['Which certificates are your best?']);
        }
        if (has(/\b(list|all|every|show|what|which|have)\b/) && !has(/\b(nptel|google|ibm|nasscom|coursera|credly|java|python|management|gen ai|genai)\b/)) {
          return reply('I hold **' + certs.length + ' certificates**:\n' + certs.map(function (c) { return '- ' + certLine(c); }).join('\n') + '\n\nMy strongest three are highlighted on the page; **More certificates** shows everything.', 'certificates', ['Which certificates are your best?', 'Can I verify them?']);
        }
      }

      // role fit ("are you a fit for a data analyst role", "which project for an ML internship")
      const role = roleIn(t);
      if (role && !mp.length && (has(/\b(fit|suit\w*|right|qualif\w*|eligible|apply\w*|match\w*|ready|capable|candidate|consider\w*|hire|hiring|looking for|need|vacancy|opening|position|role|job|intern|internship|worth|good for|best for|why|experience|able|can you)\b/) || (ctx.lastTopic === 'role' && has(/^(what about|how about|and|ok and)\b/)))) {
        const ans = roleAnswer(role, has(/\bprojects?\b/) ? 'projects' : 'skills');
        if (ans) return reply(ans, 'role', ['Which certificates are your best?', 'What projects have you built?', 'How can I contact you?'], { lastRole: role.id });
      }

      // projects by topic ("which project uses machine learning", "any NLP work?")
      const topic = TOPICS.filter(function (x) { return x.rx.test(t); })[0];
      if (topic && !mp.length && has(/\b(project|projects|built|build|made|app|apps|work|worked|examples?|show|which|any|have you)\b/) && !has(/\b(do you know|can you code)\b/)) {
        const ps = projects.map(function (p) { return { p: p, h: hits(p._text, topic.kw).length }; }).filter(function (x) { return x.h > 0; }).sort(function (a, b) { return b.h - a.h; }).slice(0, 4);
        if (ps.length) return reply('Here is where I\'ve worked on **' + topic.label + '**:\n' + ps.map(function (x) { return '- **' + x.p.name + '**: ' + x.p.kicker + '. ' + sentence1(x.p.description, 230); }).join('\n'), 'projects', ps.slice(0, 2).map(function (x) { return 'Tell me about ' + x.p.name; }), { lastProject: ps[0].p.id });
      }

      // newest project: no dates in the data, so say so
      if (!mp.length && has(/\b(latest|newest|recent|recently|last)\b/) && has(/\b(project|built|made|build|work)\b/)) {
        const p = featured[0] || projects[0];
        return reply('I haven\'t put dates on my projects, so I won\'t pretend to know which is newest. The one I\'d show first is **' + p.name + '**, my most complete build:\n\n' + projOverview(p), 'project', ['Show me the tech stack', 'What other projects do you have?'], { lastProject: p.id });
      }

      // live / deployed
      if (!mp.length && has(/\b(deployed|are (they|your projects?) live|live projects?|working demos?|hosted)\b/)) {
        return reply('**' + liveProjects.length + ' of my ' + projects.length + ' projects are live**, each with a working demo and its code on GitHub:\n' + liveProjects.map(function (p) { return '- **' + p.name + '**: ' + linkMd(p); }).join('\n'), 'projects', ['Show me your best project', 'Tell me about your skills']);
      }

      // tech across all projects
      if (!mp.length && has(/\b(all|every|across|overall|combined|different)\b/) && has(/\b(tech|technology|technologies|stack|tools|libraries|frameworks)\b/) && has(/\b(project|projects|built|used|use)\b/)) {
        const cnt = {}; projects.forEach(function (p) { (p.stack || []).forEach(function (s) { cnt[s] = (cnt[s] || 0) + 1; }); });
        const top = Object.keys(cnt).sort(function (a, b) { return cnt[b] - cnt[a]; }).slice(0, 10);
        return reply('Across my ' + projects.length + ' projects the most-used tools are:\n' + top.map(function (k) { return '- **' + k + '**: ' + cnt[k] + ' project' + (cnt[k] > 1 ? 's' : ''); }).join('\n'), 'skills', ['What are your skills?', 'What projects have you built?']);
      }

      // project: purpose / lessons / challenges
      if (target && has(/\b(why|purpose|problem|solve|solves|goal|use case|motivation|inspired|idea|for what)\b/)) {
        return reply('**' + target.name + '**' + (target.tagline ? ': ' + target.tagline : '') + '\n\n' + target.description + (linkMd(target) ? '\n\n' + linkMd(target) : ''), 'project', ['Show me the tech stack', 'How does it work?'], { lastProject: target.id });
      }
      if (target && has(/\b(learn|learned|learnt|challenge|challenges|difficult|hardest|struggle|lesson|lessons|proud)\w*\b/)) {
        return reply('I haven\'t written a lessons-learned note for **' + target.name + '**, so I won\'t invent one. What stands out technically:\n' + (target.highlights || []).slice(0, 3).map(function (h) { return '- ' + h; }).join('\n'), 'project', ['Show me the tech stack', 'What other projects do you have?'], { lastProject: target.id });
      }

      // trainer role details + internship history
      if (trainerObj && !mp.length) {
        if (has(/\b(done|did|any|previous|prior|past|have you)\b/) && has(/\b(internship|internships|intern|work experience|job experience|professional experience|industry experience|worked)\b/) && !has(/\b(skill|project)\b/)) {
          return reply('My hands-on work experience is the **' + trainerObj.role + '** role at **' + trainerObj.org + '** (' + trainerObj.period + ', ' + trainerObj.type.toLowerCase() + '). I haven\'t listed a formal internship yet, which is exactly why I\'m looking for one. Beyond that, I\'ve shipped ' + liveProjects.length + ' live projects.', 'experience', ['What projects have you built?', 'Are you available for internships?']);
        }
        if (has(/\b(rb web|trainer|training|teach|teaching|teaches|taught|students|batch|batches|mentor|instructor|classes)\b/)) {
          if (has(/\bhow many\b|\bbatch size\b|\bat a time\b/)) return reply('I train **batches of ' + (batchAch ? batchAch.value : '10') + ' students at a time**, in live online sessions.', 'experience', ['What do you teach?', 'Tell me about your experience']);
          if (has(/\b(role|responsibilit\w*|what (did|do) you do|duties|work)\b/)) return reply(byFact('experience').text, 'experience', ['What do you teach?', 'How many students do you teach?', 'What projects have you built?']);
          if (has(/\bhow long\b|\bsince when\b|\bwhen did you (start|join)\b|\bduration\b|\bstart date\b/)) return reply('I started as an ' + trainerObj.role + ' at ' + trainerObj.org + ' in **' + trainerObj.period.split('–')[0].trim() + '**, and it\'s ongoing (' + trainerObj.type.toLowerCase() + ').', 'experience', ['What do you teach?']);
          if (has(/\b(subjects?|topics?|tools?|courses?|cover|covers|teach|teaches|taught)\b/) && !has(/\bwhat (did|do) you do\b/)) return reply('I teach **' + trainerObj.focus + '**. ' + (trainerObj.points[1] || ''), 'experience', ['How many students do you teach?', 'What are your skills?']);
        }
      }

      // education details
      if (!has(/\b(project|certificate|nptel)\b/)) {
        if (has(/\b(graduat\w*|passing out|pass out|final year|which year|what year|current year|year of study|semester)\b/)) return reply('I\'m in my ' + (yearWord ? yearWord.toLowerCase() : 'current') + ' year of the ' + edu.degree + ' at **' + edu.school + '** (' + edu.period + ')' + (gradYear ? ', so I graduate in **' + gradYear + '**' : '') + '.', 'education', ['Are you available for internships?', 'What is your CGPA?']);
        if (has(/\b(cgpa|gpa)\b/)) return reply('My CGPA is **' + edu.cgpa + '** in the ' + edu.degree + ' at ' + edu.school + '.', 'education', ['When will you graduate?', 'What certificates do you have?']);
        if (has(/\b(12th|xii|twelfth|class 12|intermediate|higher secondary)\b/)) return reply('I scored **' + edu.classXII + '** in Class XII.', 'education', ['What is your CGPA?']);
        if (has(/\b(10th|tenth|class 10|class x|matric|madhyamik)\b/)) return reply('I scored **' + edu.classX + '** in Class X.', 'education', ['What is your CGPA?']);
        if (has(/\b(which|what) (college|university|institute)\b|\bwhere (do|did|are) you (study|studying|studied)\b|\byour (college|university)\b/)) return reply('I study at **' + edu.school + '** (' + edu.place + '), pursuing a ' + edu.degree + ', ' + edu.period + '.', 'education', ['What is your CGPA?', 'When will you graduate?']);
        if (has(/\b(are you|you a) (a )?(fresher|student)\b|\bstill (studying|a student)\b/)) return reply('Yes, I\'m a ' + (yearWord ? yearWord.toLowerCase() + '-year ' : '') + 'B.Tech student, so I\'m looking for **internships and entry-level roles**. ' + (byFact('availability') ? '' : ''), 'education', ['Why should I hire you?', 'What projects have you built?']);
      }

      // remote / relocation, then availability
      if (has(/\b(remote|relocat\w*|onsite|on site|hybrid|work from home|wfh|willing to move)\b/)) return reply(byFact('relocation').text, 'relocation', ['Are you available for internships?', 'How can I contact you?']);
      if (has(/\b(join|joining|start|starting|notice|immediate|immediately|available|availability|free to|how soon|when can you|full time|fulltime|part time|parttime|freelance|contract basis)\b/) && !has(/\b(free time|spare time|project|certificate|link|demo|live|code)\b/)) {
        return reply(byFact('availability').text + (/directly/.test(byFact('availability').text) ? '' : ' To discuss exact dates: ' + contactLine() + '.'), 'availability', ['Why should I hire you?', 'What are your skills?', 'How can I contact you?']);
      }

      // soft skills, answered only with what the data can back up
      if (!mp.length) {
        if (has(/\b(team ?work|teamwork|team player|work(ing)? (in|with) (a )?team|collaborat\w*|work with others|team)\b/)) {
          return reply('I haven\'t described a formal team project on this portfolio, so I\'ll stick to what I can back up. I take products from data and models to a deployed interface on my own, and teaching live batches of ' + (batchAch ? batchAch.value : '10') + ' students means I\'m used to explaining technical ideas to a group in real time. **Hackathon Team Maker** is also built around how teams work: it balances skills, experience and working style. For how I work with others day to day, ask me directly: ' + contactLine() + '.', 'softskills', ['Tell me about Hackathon Team Maker', 'Tell me about your experience']);
        }
        if (has(/\b(communicat\w*|explain\w*|presentation|public speaking)\b/) && has(/\b(skill|skills|good|how|can you|are you|ability)\b/)) {
          return reply('Explaining things is something I practise weekly: as an ' + (trainerObj ? trainerObj.role : 'online trainer') + ' I run live online sessions for a batch of ' + (batchAch ? batchAch.value : '10') + ' students on data analysis, ML and web development. My projects also come with plain-language explanations (COSMOS cites its evidence, Hackathon Team Maker explains every team it forms).', 'softskills', ['Tell me about your experience', 'What projects have you built?']);
        }
        if (has(/\b(problem solving|problem solver|analytical|logical thinking|critical thinking)\b/)) {
          return reply('Two things I can point to: I\'ve solved **100+ Data Structures and Algorithms problems on LeetCode**, and in COSMOS the engine tests competing explanations against evidence and refuses to conclude below a 0.45 confidence floor instead of guessing.', 'softskills', ['Tell me about COSMOS', 'What are your achievements?']);
        }
        if (has(/\b(leader|leadership|lead a team|manage\w*)\b/)) {
          return reply('I haven\'t listed a formal leadership title on this portfolio, so I won\'t claim one. The closest thing is running live training sessions for ' + (batchAch ? batchAch.value : '10') + ' students at a time. If you\'d like to know more, ask me directly: ' + contactLine() + '.', 'softskills', ['Tell me about your experience']);
        }
        if (has(/\b(learn\w* (fast|quickly)|quick learner|fast learner|self taught|adapt\w*|keen to learn|willing to learn)\b/)) {
          return reply('Here is the evidence rather than a claim: **' + certs.length + ' certificates** from Google, IBM, NPTEL and Nasscom, **' + projects.length + ' projects** across ML, NLP and full-stack (' + liveProjects.length + ' live), and a trainer role where I have to stay ahead of the material I teach.', 'softskills', ['Which certificates are your best?', 'What projects have you built?']);
        }
        if (has(/\b(specialis\w*|specializ\w*|strongest area|main focus|core area|area of interest|interested in|interest in|passionate about|which domain|what domain|best at)\b/)) {
          return reply('My focus is **' + listJoin((profile.roles || []).map(function (r) { return r.toLowerCase(); })) + '**, with Python at the center. ' + (A.strengths || ''), 'strengths', ['What projects have you built?', 'Why should I hire you?']);
        }
      }
      return null;
    }

    /* ---------- conversation logic ---------- */
    const START = ['What projects have you built?', 'Why should I hire you?', 'What are your top certificates?', 'How can I contact you?'];

    function reply(text, topic, suggest, ctxPatch) {
      return { text: text, topic: topic, suggest: (suggest && suggest.length ? suggest : START).slice(0, 3), ctx: Object.assign({ lastTopic: topic }, ctxPatch || {}) };
    }

    function answerOne(input, ctx) {
      ctx = ctx || {};
      const raw = String(input || '').trim().slice(0, 600);
      const t = normalize(clean(raw));
      const name = ctx.name ? ctx.name.split(' ')[0] : '';
      if (!t) return reply("I didn't catch that. Try asking about my projects, skills, experience or how to contact me.", 'empty', START);

      const mentionedProjects = projectsIn(t);
      const mentionedSkills = skillsIn(t);

      // ---- small talk
      if (/^(hi+|hello+|hey+|heya|hii+|yo|hola|namaste|sup|good (morning|afternoon|evening|night)|greetings)( there| surya| bro| buddy)?$/.test(t)) {
        return reply(pick(['Hey', 'Hi', 'Hello']) + (name ? ' ' + name : '') + "! I'm Surya's AI assistant. I answer in his voice, straight from his real resume, projects and certificates. Ask me anything about me, from my projects to how to hire me.", 'greeting', START);
      }
      if (/^(how are you|how r u|how do you do|whats up|what s up|how is it going|hows it going|how you doing|how are u)( today| doing)?$/.test(t)) {
        return reply("Doing great, thanks for asking! Always happy to talk about what I've built. What would you like to know?", 'smalltalk', START);
      }
      if (/\b(thank|thanks|thx|thankyou|appreciate|cheers)\b/.test(t) && t.split(' ').length <= 6) {
        return reply(pick(['Happy to help!', 'Anytime!', 'You\'re welcome!']) + ' If you\'d like to take it further, the contact form below goes straight to my inbox.', 'thanks', ['How can I contact you?', 'Can I download your resume?']);
      }
      if (/^(bye|goodbye|see you|see ya|cya|take care|good night|ok bye|later)\b/.test(t)) {
        return reply('Thanks for stopping by' + (name ? ', ' + name : '') + '! If you want to work together, reach me at ' + contactLine() + '.', 'bye', ['How can I contact you?']);
      }
      if (/^(ok|okay|cool|nice|great|awesome|wow|good|got it|alright|fine|k|sure)[.! ]*$/.test(t)) {
        return reply('Glad that helps! Anything else you\'d like to know, such as my projects, skills or experience?', 'ack', START);
      }
      if (/\b(fuck|shit|bitch|asshole|bastard|stupid bot|idiot)\b/.test(t)) {
        return reply("Let's keep it friendly. I'm happy to answer anything about my work, projects or skills.", 'abuse', START);
      }
      if (/\b(joke|funny|make me laugh)\b/.test(t)) {
        return reply('A SQL query walks into a bar, goes up to two tables and asks: "Can I join you?" 😄 Now, want to hear about something I actually built?', 'joke', ['What projects have you built?']);
      }
      if (/^(who are you|who r u|who is this|what are you|introduce yourself|who am i talking to|who s this)\b/.test(t)) {
        return reply("I'm an AI assistant on Surya's portfolio, answering in his voice from his real information. Here's the person I speak for:\n\n" + identityText, 'identity', START);
      }
      if (/\b(your name|ur name|who is surya|who is surya deep roy|full name)\b/.test(t)) {
        return reply('My name is **' + profile.name + '**. (I\'m his AI assistant, speaking in his voice.) ' + profile.summary, 'identity', START);
      }
      if (/(what can you (do|help|answer)|how can you help|what (can|should) i ask|what do you know|help me)\b/.test(t) && t.split(' ').length <= 8) {
        return reply('Ask me anything about me! For example my **projects** (with live demos), **skills**, **experience**, **education**, **certificates**, or **how to hire or contact me**. Type it the way you\'d say it, no special format needed.', 'help', START);
      }
      if (/\b(where (do|are|did) you (live|stay|based|located|reside|from)|where (are|r) you from|your (city|location|town|hometown)|which (city|state|country) (are|do) you)\b/.test(t)) {
        return reply(facts.filter(function (f) { return f.id === 'location'; })[0].text, 'location', ['How can I contact you?', 'Are you available for internships?']);
      }
      if (/(are you|r u|you a) (a )?(real|human|bot|robot|ai|chatgpt|gpt|person|actual|machine)|(is this|am i talking to) (a )?(real|human|bot|ai|surya)|who (made|built|created|trained) you|what (model|llm) (are you|do you use)|which (model|llm)|are you (surya|him)/.test(t)) {
        return reply(facts.filter(function (f) { return f.id === 'about-bot'; })[0].text, 'meta', ['What projects have you built?', 'How can I contact you?']);
      }
      if (/(how|what).*(do|does|did|are).*(you|this|bot|chatbot).*(work|made|built|trained|powered)|how was this (chatbot|bot) (made|built)/.test(t) && /(chatbot|bot|you|this)/.test(t) && !mentionedProjects.length) {
        return reply(facts.filter(function (f) { return f.id === 'about-bot'; })[0].text + '\n\n' + facts.filter(function (f) { return f.id === 'portfolio-meta'; })[0].text, 'meta', ['Tell me about COSMOS']);
      }
      if (/how (was|is) (this|your) (website|site|portfolio|page) (made|built)|(what|which) (tech|technolog|stack|framework).*(website|site|portfolio|page)|(website|site|portfolio) (built|made) with/.test(t)) {
        return reply(facts.filter(function (f) { return f.id === 'portfolio-meta'; })[0].text, 'meta', ['Tell me about COSMOS']);
      }

      // ---- clearly private / sensitive
      if (/\b(girlfriend|boyfriend|relationship|married|marriage|single|dating|crush|religion|caste|politic|vote|party|salary of|parents|father|mother|family|age|old are you|birthday|dob|date of birth|height|weight|aadhaar|aadhar|pan card|password|address of|home address)\b/.test(t) && !/\b(project|skill|certificate)\b/.test(t)) {
        return reply("That's a bit personal, so I'll skip it here. I'm happy to talk about my work, projects, skills and experience though. For anything else, you can ask me directly: " + contactLine() + '.', 'private', START);
      }

      // ---- obvious off-topic
      if (/\b(weather|temperature|news|stock price|bitcoin|crypto|cricket score|ipl|movie review|recipe|capital of|who is the (president|prime minister)|translate|horoscope|lottery|president of|prime minister|define the word|meaning of life)\b/.test(t) && !mentionedProjects.length && !mentionedSkills.length) {
        return reply("That's outside what I can help with. I'm here to talk about Surya's work: projects, skills, experience and certificates. Want to start with one of those?", 'offtopic', START);
      }
      if (/\b(write|generate|create|make|give)\b.*\b(code|program|script|essay|poem|story|email|letter|function|algorithm)\b/.test(t) && !/\b(your|you)\b.*\b(project|portfolio)\b/.test(t)) {
        return reply("I'm not a general coding assistant, I only talk about Surya's work and background. But if you're hiring for a Python / ML / full-stack role, I'd love to chat: " + contactLine() + '.', 'offtopic', START);
      }

      // ---- v3 smart layer (certificates, roles, education, availability, soft skills...)
      const smartReply = smart(t, raw, ctx, mentionedProjects);
      if (smartReply) return smartReply;

      // ---- direct contact intents (high precision)
      const asksPhone = /\b(phone|mobile|whatsapp|number|call|contact no|cell)\b/.test(t) && !/\b(roll|serial|how many|certificate number|number of)\b/.test(t);
      const asksEmail = /\b(email|e mail|mail|gmail|mail id)\b/.test(t);
      if ((asksPhone || asksEmail) && !mentionedProjects.length) {
        if (asksPhone && !asksEmail) return reply('You can call or WhatsApp me on **' + profile.phone + '**. Email works too: **' + profile.email + '**.', 'contact', ['Can I download your resume?', 'Are you available for internships?']);
        if (asksEmail && !asksPhone) return reply('My email is **' + profile.email + '**. You can also call or WhatsApp **' + profile.phone + '**, or use the contact form below.', 'contact', ['Can I download your resume?']);
        return reply('Reach me by ' + contactLine() + ', or use the contact form below.', 'contact', ['Can I download your resume?']);
      }
      if (/\b(linkedin|github|leetcode|social|links?)\b/.test(t) && !/project|repo|live|demo|source/.test(t)) {
        const l = profile.links || {};
        if (/leetcode/.test(t) && !l.leetcode) return reply("I solved **100+** problems on LeetCode, but I haven't linked my profile on this page yet. You can find my code on [GitHub](" + l.github + ').', 'links', ['What are your achievements?']);
        return reply('Find me here: ' + linksLine() + '.', 'links', ['How can I contact you?']);
      }
      if (/\b(resume|cv|curriculum)\b/.test(t)) {
        return reply(facts.filter(function (f) { return f.id === 'resume'; })[0].text, 'resume', ['How can I contact you?', 'Are you available for internships?']);
      }

      if (/\b(where|how) (can|do) (i|we) (find|see|view|get|check|access|read)\b.*\b(your |ur )?(code|source|repos?|repositories|projects?|work)\b|\byour (code|source code|repos|repositories)\b/.test(t) && !mentionedProjects.length) {
        return reply('All my code lives on GitHub: [' + (profile.links || {}).github + '](' + (profile.links || {}).github + '). Every project also has its own live demo and repo link in the Projects section:\n' + projectList(projects), 'projects', projects.slice(0, 3).map(function (p) { return 'Tell me about ' + p.name; }));
      }

      // ---- certificates (specific lookups)
      if (/\b(certificate|certificates|certification|certifications|certified|cert|course|courses|badge|credential)\b/.test(t) || (!mentionedProjects.length && /\b(nptel|coursera|credly|nasscom|ibm)\b/.test(t) && t.split(' ').length <= 6)) {
        const terms = ['nptel', 'google', 'coursera', 'ibm', 'nasscom', 'credly', 'java', 'management', 'gen ai', 'genai', 'python', 'exploration', 'artificial intelligence', 'data analysis', 'skillsbuild', 'iit'];
        const hit = terms.filter(function (x) { return hasTerm(t, x); });
        if (hit.length) {
          const m = certs.filter(function (c) {
            const hay = clean(c.title + ' ' + c.issuer + ' ' + c.id);
            return hit.some(function (x) { return hay.indexOf(x === 'genai' ? 'gen ai' : x) !== -1; });
          });
          if (m.length && m.length < certs.length) {
            return reply(m.map(function (c) { return facts.filter(function (f) { return f.cert === c.id; })[0].text; }).join('\n\n'), 'certificate', ['What other certificates do you have?', 'What are your achievements?']);
          }
        }
      }

      // ---- projects
      const lastP = ctx.lastProject ? projects.filter(function (p) { return p.id === ctx.lastProject; })[0] : null;
      const aspect = (function () {
        if (/(tech|stack|built with|made with|technolog|librar|framework|language|tools?)\b/.test(t) && !/\b(skills?)\b/.test(t)) return 'stack';
        if (/(link|url|live|demo|github|repo|repository|source|visit|website|try it|see it|open it)/.test(t)) return 'links';
        if (/(how (does|did|do|is)|work|architecture|pipeline|feature|algorithm|model|approach|implement|inside|under the hood|more|detail|explain|challenge|difficult|result|metric|accuracy|test|highlight|interesting)/.test(t)) return 'how';
        return 'overview';
      })();

      if (mentionedProjects.length >= 2 && /\b(compare|difference|vs|versus|between|better)\b/.test(t)) {
        return reply(mentionedProjects.slice(0, 3).map(function (p) { return '**' + p.name + '** (' + p.category + '): ' + p.description.split('. ')[0] + '. Stack: ' + (p.stack || []).slice(0, 5).join(', ') + '.'; }).join('\n\n'), 'project', ['Show me the tech stack', 'What other projects do you have?']);
      }
      if (mentionedProjects.length >= 1 && !(mentionedSkills.length && aspect === 'overview' && /\b(do you|have you|experience|know|skill)\b/.test(t) && mentionedProjects.length === 0)) {
        const p = mentionedProjects[0];
        const body = aspect === 'stack' ? projStack(p) : aspect === 'links' ? projLinks(p) : aspect === 'how' ? projHow(p) : projOverview(p);
        const extra = /\b(reach|contact|email|phone|hire|call|message)\b/.test(t) ? '\n\nAnd to reach me: ' + contactLine() + '.' : '';
        return reply(body + extra, 'project', ['Show me the tech stack', aspect === 'links' ? 'What other projects do you have?' : 'Where can I see it live?', 'How does it work?'], { lastProject: p.id });
      }
      if (lastP && (/^(tell me more|more|more details|go on|continue|and|what about it|how does it work|explain it|link|links|live|github|tech stack|stack|where can i see it( live)?|show me the tech stack|what about the (live )?(link|demo|code|github)|what about (its|the) .*)$/.test(t) || (/\b(it|its|that one|this project|that project)\b/.test(t) && t.split(' ').length <= 8))) {
        const body = aspect === 'stack' ? projStack(lastP) : aspect === 'links' ? projLinks(lastP) : aspect === 'how' ? projHow(lastP) : projHow(lastP);
        return reply(body, 'project', ['What other projects do you have?', 'Show me your best project'], { lastProject: lastP.id });
      }
      if (/\b(best|favou?rite|proudest|top|flagship|main|biggest|most (complex|impressive|challenging|advanced)|show me your best)\b.*\b(project|work|thing|built)\b|\bbest project\b/.test(t) && featured.length) {
        const p = featured[0];
        return reply('If I could show only one, it\'s **' + p.name + '**. It\'s the most complex thing I\'ve built.\n\n' + projOverview(p), 'project', ['Show me the tech stack', 'What other projects do you have?'], { lastProject: p.id });
      }
      if (/(how many|number of|count).*projects?/.test(t)) {
        return reply('I\'ve got **' + projects.length + ' projects** on this portfolio so far, and I keep adding more:\n' + projectList(projects), 'projects', projects.slice(0, 3).map(function (p) { return 'Tell me about ' + p.name; }));
      }
      const cat = (function () {
        if (/\b(ml|machine learning|ai|artificial|model|predict)/.test(t)) return /\b(ml|machine|predict|model|ai|artificial)/;
        if (/\b(nlp|language processing|sentiment|text)\b/.test(t)) return /nlp|sentiment|text|language|moderation/;
        if (/\b(full.?stack|web|react|frontend|backend|api)\b/.test(t)) return /react|next|node|fastapi|flask|express|full/;
        if (/\b(data|analysis|analytics|dashboard)\b/.test(t)) return /data|pandas|analysis|chart/;
        return null;
      })();
      if (mentionedSkills.length && /\bprojects?\b|\b(which|where|what)\b.*\b(use|used|using|built with|made with)\b/.test(t) && !/\b(do you|can you) know\b/.test(t)) {
        const m = projects.filter(function (p) {
          return mentionedSkills.some(function (s) { return (p.stack || []).some(function (x) { return x.toLowerCase().indexOf(s) !== -1; }) || (s.length > 3 && p._text.indexOf(s) !== -1); });
        });
        if (m.length) {
          return reply('I\'ve used **' + listJoin(mentionedSkills.map(function (s) { return (skillDict[s] || { name: s }).name; })) + '** in:\n' + m.map(function (p) { return '- **' + p.name + '**: ' + p.kicker; }).join('\n'), 'projects', m.slice(0, 2).map(function (p) { return 'Tell me about ' + p.name; }), { lastProject: m[0].id });
        }
      }
      if (cat && /\b(projects?|built|build|made|work|portfolio|show|any|have you|experience)\b/.test(t)) {
        const m = projects.filter(function (p) { return cat.test(p._text); });
        if (m.length) {
          return reply('Projects that fit:\n' + m.map(function (p) { return '- **' + p.name + '**: ' + p.kicker + '. ' + p.description.split('. ')[0] + '.'; }).join('\n'), 'projects', m.slice(0, 2).map(function (p) { return 'Tell me about ' + p.name; }), { lastProject: m[0].id });
        }
      }

      if (mentionedSkills.length && /^(what is|what are|what s|whats|explain|define|meaning of)\b/.test(t)) {
        const lines = mentionedSkills.slice(0, 2).map(skillAnswer).filter(Boolean);
        if (lines.length) return reply("I'm here to talk about my own work rather than give lessons, but here's how it fits in my background:\n\n" + lines.join('\n\n'), 'skills', ['What projects have you built?', 'What are your skills?']);
      }

      // ---- skills ("do you know X?")
      const isSkillCheck = /\b(do you|can you|have you|are you|know|use|used|using|work with|worked with|experience|familiar|proficient|comfortable|good at|expert|skilled|skill|learn|learned|build with|written|write)\b/.test(t) || t.split(' ').length <= 3;
      if (mentionedSkills.length && isSkillCheck && !/\b(projects?)\b/.test(t)) {
        const lines = mentionedSkills.slice(0, 3).map(skillAnswer).filter(Boolean);
        if (lines.length) return reply(lines.join('\n\n'), 'skills', ['What projects have you built?', 'What are your skills?']);
      }
      const unk = t.match(/\b(?:do you (?:know|use)|have you (?:used|worked (?:with|on)|learn(?:ed|t)?)|experience (?:in|with)|familiar with|can you (?:use|code in|work with)|know how to use|are you good (?:at|in|with)) ([a-z0-9+#.][a-z0-9+#. ]{1,24})$/);
      if (unk && !mentionedSkills.length) {
        const term = unk[1].replace(/\b(a|an|the|any|some)\b/g, '').trim();
        if (term && !/\b(you|me|surya|anything|something)\b/.test(term)) {
          return reply('**' + term + '** isn\'t in my current toolkit, and I don\'t want to overclaim. What I work with day to day is ' + listJoin(((profile.skills || [])[0] || { items: [] }).items.concat(['FastAPI', 'React', 'Scikit-learn'])) + '. If your team uses ' + term + ', I\'m happy to talk about picking it up: ' + contactLine() + '.', 'skills', ['What are your skills?', 'What projects have you built?']);
        }
      }

      // ---- skills overview / groups
      const byId = function (id) { return facts.filter(function (f) { return f.id === id; })[0]; };
      if (/\b(favou?rite|best|main|primary|strongest|preferred)\b.*\blanguage\b/.test(t)) {
        return reply('**Python** is my main language, for ML, data and backends. I also use JavaScript for the web, SQL for data, and I know C++ and Java (99/100 in NPTEL Java).', 'skills', ['What projects have you built?', 'What are your skills?']);
      }
      if (/\bprogramming languages?\b/.test(t) || /\blanguages? (do )?you (know|use|code|write|work)\b/.test(t)) {
        return reply(byId('skills-Languages').text + ' Python is my main one.', 'skills', ['What projects have you built?']);
      }
      if (/\b(databases?|dbms)\b/.test(t) && !mentionedProjects.length) {
        return reply(byId('skills-Databases').text + ' I use SQLite in COSMOS and Hackathon Team Maker, and SQL queries throughout my data work.', 'skills', ['What projects have you built?']);
      }
      if (/\b(frontend|front end)\b/.test(t) && !mentionedProjects.length) return reply(byId('skills-Frontend').text + ' You can see it in Whisper and Hackathon Team Maker, and I teach React to my students.', 'skills', ['What projects have you built?']);
      if (/\b(backend|back end)\b/.test(t) && !mentionedProjects.length) return reply(byId('skills-Backend').text + ' COSMOS and Hackathon Team Maker run on FastAPI.', 'skills', ['What projects have you built?']);
      if ((/\b(your|ur) (skills?|tech stack|toolkit|technologies|expertise|strongest skills)\b|what (are|r) your skills|what (do|can) you (know|work with|use)\b|\btech stack\b/.test(t)) && !mentionedProjects.length) {
        return reply(byId('skills').text, 'skills', ['Do you know React?', 'Tell me about your ML work', 'What projects have you built?']);
      }

      // ---- retrieval fallback
      const hits = search(t, 3, 0.55);
      const top = hits[0];
      const THRESH = 2.4;
      if (top && top.score >= THRESH) {
        let text = top.f.text;
        const suggest = top.f.suggest;
        const patch = top.f.project ? { lastProject: top.f.project } : {};
        if (top.f.project) {
          const pp = projects.filter(function (p) { return p.id === top.f.project; })[0];
          text = aspect === 'stack' ? projStack(pp) : aspect === 'links' ? projLinks(pp) : /(prevent|avoid|handle|secure|protect|validate|test|detect|score|rank|optimi[sz]e|moderate|filter|decid|conclude|conclusion)/.test(t) ? projHow(pp) : (aspect === 'how' ? projHow(pp) : text);
        }
        // Combine two strongly relevant, different-topic facts for compound questions
        const second = hits[1];
        if (second && second.score >= top.score * 0.85 && second.f.topic !== top.f.topic && /\band\b|&|,/.test(raw) && top.f.topic !== 'project' && second.f.topic !== 'project') {
          text += '\n\n' + second.f.text;
        }
        return reply(text, top.f.topic, suggest, patch);
      }

      const near = search(t, 4, 0.55).filter(function (h) { return h.score > 0.9; });
      const nearQ = near.map(function (h) { return TQ[h.f.topic]; }).filter(function (q, i, a) { return q && a.indexOf(q) === i; });
      return reply("I don't have a solid answer for that in my notes, and I'd rather not guess. " + (nearQ.length ? 'The closest things I can speak to are listed below. ' : 'I can tell you about my **projects**, **skills**, **experience**, **certificates** and **education**. ') + 'Or ask me directly: ' + contactLine() + '.', 'fallback', nearQ.concat(START));
    }

    /* Compound questions ("tell me about COSMOS and what is your CGPA") are split, answered one by one and merged. */
    function answer(input, ctx) {
      ctx = ctx || {};
      const raw = String(input || '').trim();
      const parts = raw.split(/\?+|;|\s+and also\s+|\s+also\s+|\s+and\s+(?=(?:what|how|where|which|do|does|can|are|is|tell|show|why|who|when)\b)/i).map(function (s) { return s.trim(); }).filter(function (s) { return clean(s).split(' ').length >= 2; });
      if (parts.length < 2 || parts.length > 3) return answerOne(raw, ctx);
      let c = Object.assign({}, ctx), texts = [], last = null, seen = {};
      for (let i = 0; i < parts.length; i++) {
        const r = answerOne(parts[i], c);
        if (['fallback', 'empty', 'offtopic', 'private', 'abuse'].indexOf(r.topic) !== -1) return answerOne(raw, ctx);
        const key = r.topic + '|' + (r.ctx && r.ctx.lastProject || '');
        if (seen[key]) continue; seen[key] = 1;
        texts.push(r.text); last = r; c = Object.assign(c, r.ctx);
      }
      if (texts.length < 2) return answerOne(raw, ctx);
      return { text: texts.join('\n\n'), topic: last.topic, suggest: last.suggest, ctx: Object.assign({}, c) };
    }

    function relevant(question) {
      return search(normalize(clean(question)), 4, 0.8).filter(function (h) { return h.score > 0.8; }).map(function (h) { return '- ' + h.f.text.replace(/\n+/g, ' '); }).join('\n');
    }

    function fullKnowledge() {
      const lines = [];
      lines.push('NAME: ' + profile.name + ' | TITLE: ' + profile.title + ' | LOCATION: ' + profile.location);
      lines.push('CONTACT: email ' + profile.email + ' | phone/WhatsApp ' + profile.phone + ' | GitHub ' + (profile.links || {}).github + ' | LinkedIn ' + (profile.links || {}).linkedin);
      lines.push('STATUS: ' + profile.status);
      lines.push('SUMMARY: ' + profile.summary);
      lines.push('EDUCATION: ' + edu.degree + ', ' + edu.school + ', ' + edu.period + ', CGPA ' + edu.cgpa + ', Class XII ' + edu.classXII + ', Class X ' + edu.classX);
      (profile.experience || []).forEach(function (e) { lines.push('EXPERIENCE: ' + e.role + ' at ' + e.org + ', ' + e.period + ' (' + e.type + '). ' + e.points.join(' ')); });
      lines.push('SKILLS: ' + (profile.skills || []).map(function (g) { return g.group + ': ' + g.items.join(', '); }).join(' | '));
      projects.forEach(function (p) { lines.push('PROJECT ' + p.name + ' (' + p.kicker + ', ' + p.status + '): ' + p.description + ' Highlights: ' + (p.highlights || []).join(' ') + ' Stack: ' + (p.stack || []).join(', ') + '. Live: ' + p.live + ' GitHub: ' + p.github); });
      certs.forEach(function (c) { lines.push('CERTIFICATE: ' + c.title + ', ' + c.issuer + ', ' + c.date + (c.score ? ', score ' + c.score : '') + (c.verify ? ', verify ' + c.verify : '')); });
      (profile.achievements || []).forEach(function (a) { lines.push('ACHIEVEMENT: ' + a.detail); });
      lines.push('TOP CERTIFICATES (highlighted on the site): ' + topCerts().map(function (c) { return c.title + ' - ' + (c.why || c.issuer); }).join(' | '));
      lines.push('PROJECT TAGLINES: ' + projects.map(function (p) { return p.name + ': ' + (p.tagline || p.kicker); }).join(' | '));
      Object.keys(A).forEach(function (k) { lines.push('ANSWER ' + k + ': ' + (A[k] || 'NOT PROVIDED (do not invent; direct the visitor to email/phone)')); });
      return lines.join('\n');
    }

    function systemPrompt() {
      return 'You are the AI assistant on the portfolio website of ' + profile.name + '. Answer visitors in the first person as ' + firstName + ', in a warm, confident, concise voice (2-6 sentences, short bullet lists when useful, Markdown allowed). ' +
        'Use ONLY the knowledge below. Never invent facts, numbers, dates, employers or links. If something is not in the knowledge, say you have not shared that and point to the email/phone. ' +
        'If asked whether you are human or an AI, say clearly you are an AI assistant answering from ' + firstName + "'s real information. Politely decline unrelated requests (general coding help, news, etc.) and steer back to " + firstName + "'s work. " +
        'Phone, email and links in the knowledge may be shared freely. ' +
        'For role-fit questions (data analyst, ML, Python, full-stack...), cite concrete projects, skills and certificates from the knowledge and be honest that you are a student seeking an internship or entry-level role. ' +
        'For soft-skill questions (teamwork, leadership), only claim what the knowledge supports. Never use filler or hype. Understand typos and Hinglish, but reply in clear English.\n\nKNOWLEDGE:\n' + fullKnowledge();
    }

    return { answer: answer, search: search, relevant: relevant, fullKnowledge: fullKnowledge, systemPrompt: systemPrompt, starters: START, facts: facts };
  }

  return { create: create };
});
