# Surya Deep Roy — Portfolio

A hand-built portfolio with a built-in AI assistant, a working contact form and a data-driven project list.
**Zero dependencies** (no `npm install`), plain HTML/CSS/JS on the front end and a small Node server for the API.

```
npm start          # http://localhost:3000   (needs Node 18+)
```

---

## 1. Make the contact form email you (5 minutes, free)

Messages from the form are sent to **aec.cse.2024suryadeeproy@gmail.com** through your own Gmail.

1. Google Account → **Security** → turn on **2-Step Verification**.
2. Same page → **App passwords** → create one named "Portfolio" → copy the 16-letter password.
3. Copy `.env.example` to `.env` and fill in:
   ```
   SMTP_USER=aec.cse.2024suryadeeproy@gmail.com
   SMTP_PASS=the-16-letter-app-password
   ```
4. Run `npm start`, send a test message from the form. It should arrive in your inbox, and pressing **Reply** answers the visitor directly.

If the email service is down or not set up, the form shows the visitor a "click here to email me directly" link, so nobody gets lost.
You also get a short email each time someone starts the chat (name + email they typed).

## 2. Deploy it (free) — Vercel

1. Put this folder in a GitHub repository.
2. On vercel.com → **Add New → Project** → import the repo. No build settings needed.
3. **Settings → Environment Variables**: add `SMTP_USER` and `SMTP_PASS` (same values as above). Redeploy.
4. Optional: add your own domain under **Settings → Domains**.

Any Node host (Render, Railway, a VPS) also works: run `node server.js` and set the same variables.
Never commit `.env` (it is already in `.gitignore`).

## 3. How to add a new project (no code changes)

**Easy way:** run `npm run add-project` and answer the questions.

**Manual way:**
1. Create a folder `public/assets/projects/<your-id>/` and drop screenshots in (`1.webp`, `2.webp`… PNG/JPG also fine).
2. Open `public/data/projects.json` and copy one of the existing entries. Change the text, links and image paths.
3. `"featured": true` puts it in the **top 3** on the home page (the first three featured projects, in file order). Everything else appears under **See all projects**, which has search and category filters.

That's it. The projects section, the "See all projects" archive, the counters **and the chatbot** all update automatically.

Tip: crop screenshots to the page content (no browser tabs / taskbar) at about 1350 × 630 px.

## 4. Updating other content

| What | Where |
| --- | --- |
| Name, phone, email, links, about text, skills, experience | `public/data/profile.json` |
| Certificates | `npm run add-certificate` (or edit `public/data/certificates.json`) + PDF and thumbnail in `public/assets/certs/` |
| Resume | replace `public/assets/Surya_Deep_Roy_Resume.pdf` (keep the file name) |
| LeetCode button | put your profile URL in `links.leetcode` in `profile.json` |
| Photos | `public/assets/img/portrait.webp` (hero) and `portrait-2.webp` (about) |

**Your resume PDF still lists only COSMOS and Whisper.** Add AutoValue AI, Hackathon Team Maker and the NPTEL Principles of Management certificate, then replace the file above.

## 5. The chatbot ("Surya's AI")

It answers **any typed question** in your voice, using only the facts in your data files. It costs nothing and replies instantly because it runs in the visitor's browser (`public/js/brain.js`).

How it works: it recognises what's being asked (projects, skills, contact details, certificates, "why hire you", greetings, off-topic requests…), finds the matching facts with a BM25 search over a knowledge base generated from your JSON files, remembers the last project for follow-ups ("tell me more", "what about its tech stack"), and says "I haven't shared that" instead of inventing things.

**Teach it more about you:** fill the `answers` block in `profile.json` (these are `null` now, so the bot says "ask me directly"):
`weaknesses`, `hobbies`, `languages` (spoken), `relocation`, `salary`, `story`. Edit `availability`, `goals` and `strengths` to your taste.

**Test it from the terminal:** `npm run test:brain -- "do you know react" "how can I contact you"`

**Optional — a real LLM on top (still no purchase needed):**
The built-in engine is a custom retrieval/rules engine, not a neural language model. If you want free-form, ChatGPT-style phrasing, add these variables (free tiers exist for Groq and Google Gemini, or run Ollama locally):
```
LLM_API_KEY=...          LLM_BASE_URL=https://api.groq.com/openai/v1          LLM_MODEL=llama-3.1-8b-instant
```
The site then streams answers from that model, grounded on the same knowledge, and automatically falls back to the built-in engine if the model is slow or down. Leave the three variables empty to stay 100% free.

## 6. Project layout

```
public/            the website (index.html, css/, js/, data/, assets/)
  js/brain.js      chatbot engine (also runs on the server)
  js/main.js       rendering + animations      js/chat.js   chat window
api/               contact.js, visitor.js, chat.js, config.js   (Vercel functions / same handlers in server.js)
lib/smtp.js        tiny dependency-free email sender (Gmail, port 465)
server.js          local / VPS server
```

Visitor messages are also appended to `data/messages.jsonl` when the host's disk is writable (not on Vercel; the email is the source of truth there).

Fonts: Archivo Black and DM Sans (SIL Open Font License, included in `public/assets/fonts`).

---

## 4. What changed in v2 (design update)

- **Projects**: the top 3 featured projects now sit **side by side** (swipeable on phones). Click a card for a quick-view window with all screenshots. The **More projects** button opens every project with search and category filters.
- **Smaller type and tighter spacing** across the whole page. The landing hero is unchanged.
- **What I do** accordion (edit the text in `data/profile.json` under `"services"`), compact tech stack, and a scroll-speed marquee.
- **Particle band** (Python / ML / Data / React / Ship it.) that reacts to the cursor. Change the words in `setupMorph()` in `js/main.js`.
- **Experience timeline** that fills as you scroll, **certificates carousel** (drag or use the arrows), parallax section numbers, side dot-navigation.
- **Achievements** now include "10 students taught at a time" (edit in `data/profile.json` under `"achievements"`; the AI chatbot reads it automatically).

---

## 5. What changed in v3

- **Navbar** now shows your full name, **Suryadeep Roy**, instead of SDR.
- **Certificates now work like projects.** Only the **top 3** are shown, in smaller cards, side by side (swipeable on phones). Click a card for a preview with a *Why it matters* note. **More certificates** opens every certificate with search and an issuer filter.
  - Top 3 = the first three certificates with `"featured": true` in `certificates.json`. Current picks, chosen for Python / data / AI roles: **NPTEL Programming in Java (99%, top 2%)**, **Google Introduction to Data Analysis Using Python**, **IBM AI Fundamentals** (verified Credly badge).
  - **Adding a certificate later:** run `npm run add-certificate`, answer the questions, then drop `<id>.pdf` and `<id>.webp` into `public/assets/certs/`. It appears in *More certificates* automatically (answer *y* to feature it in the top 3). A missing thumbnail shows a placeholder instead of breaking.
- **Smarter chatbot** (`public/js/brain.js`), still free and instant:
  - understands typos, slang and a little Hinglish ("projcts u made", "wat r ur skils", "kya karte ho");
  - role-fit answers built from your data (Data Analyst, ML/AI, Python/Backend, Full-Stack, Software Engineer, Trainer);
  - certificate intents (best, how many, latest, highest score, verify), targeted education answers, trainer-role details, availability/remote questions, "any internship?" and honest soft-skill answers;
  - compound questions ("tell me about COSMOS and what is your CGPA") are split and answered together;
  - a "closest topics" fallback, and it never invents facts it doesn't have.
  - Regression suite: `npm run test:suite` (54 checks). Add your own lines in `scripts/brain-suite.js`.
- The optional LLM route now also receives the most relevant facts per question and stricter honesty rules.
- **Still empty in `profile.json` > `answers`:** `weaknesses`, `hobbies`, `languages`, `relocation`, `salary`, `story`. The bot says "ask me directly" for these; fill them in and it answers instantly.
