// Adds a new project entry: node scripts/add-project.js
// Then drop screenshots into public/assets/projects/<id>/1.webp (or .png/.jpg) and edit the entry in public/data/projects.json
const fs = require('fs'), path = require('path'), readline = require('readline');
const file = path.join(__dirname, '../public/data/projects.json');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, a => r(a.trim())));
(async () => {
  const name = await ask('Project name: ');
  const kicker = await ask('One-line type (e.g. "Chat app with AI"): ');
  const description = await ask('Short description: ');
  const category = await ask('Category (AI / ML, Full-Stack, Data, ...): ');
  const stack = (await ask('Tech stack, comma separated: ')).split(',').map(s => s.trim()).filter(Boolean);
  const live = await ask('Live URL (or empty): ');
  const github = await ask('GitHub URL (or empty): ');
  const featured = /^y/i.test(await ask('Show in the top 3 on the home page? (y/N): '));
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (list.some(p => p.id === id)) { console.log('A project with id "' + id + '" already exists.'); process.exit(1); }
  const entry = { id, name, kicker, tagline: '', featured, status: live ? 'Live' : 'In progress', category: category || 'Project', description, highlights: [], stack, live, github, aliases: [name.toLowerCase()], images: ['assets/projects/' + id + '/1.webp'] };
  // newest featured project goes first so it appears in the top 3
  featured ? list.unshift(entry) : list.push(entry);
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  fs.mkdirSync(path.join(__dirname, '../public/assets/projects/' + id), { recursive: true });
  console.log('\nAdded "' + name + '". Now put screenshots in public/assets/projects/' + id + '/ and add "highlights" in public/data/projects.json.');
  rl.close();
})();
