// Adds a certificate entry: npm run add-certificate
// Then put the PDF in public/assets/certs/<id>.pdf and a thumbnail (screenshot of the certificate) in public/assets/certs/<id>.webp
const fs = require('fs'), path = require('path'), readline = require('readline');
const file = path.join(__dirname, '../public/data/certificates.json');
const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, a => r(a.trim())));
(async () => {
  const title = await ask('Certificate title: ');
  const issuer = await ask('Issuer (e.g. "Google · Coursera"): ');
  const provider = await ask('Short provider name for the filter (e.g. Google): ') || issuer.split('·')[0].trim();
  const date = await ask('Date (e.g. "Jan 12, 2027"): ');
  const score = await ask('Score (or empty): ');
  const note = await ask('Short note (or empty): ');
  const why = await ask('Why it matters for jobs (one sentence, used by the chatbot): ');
  const verify = await ask('Verification URL (or empty): ');
  const featured = /^y/i.test(await ask('Show in the TOP 3 on the home page? (y/N): '));
  const id = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const list = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (list.some(c => c.id === id)) { console.log('A certificate with id "' + id + '" already exists.'); process.exit(1); }
  const entry = { id, title, issuer, provider, featured, date, score, note, why, file: 'assets/certs/' + id + '.pdf', thumb: 'assets/certs/' + id + '.webp', verify };
  featured ? list.unshift(entry) : list.push(entry);
  fs.writeFileSync(file, JSON.stringify(list, null, 2));
  console.log('\nAdded "' + title + '". Now add public/assets/certs/' + id + '.pdf and ' + id + '.webp.');
  if (featured) console.log('Only the first 3 featured certificates show on the home page. Set "featured": false on one you want to demote.');
  rl.close();
})();
