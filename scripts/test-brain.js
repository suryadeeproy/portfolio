// Quick check of the chatbot engine: node scripts/test-brain.js "your question"
const fs = require('fs'), path = require('path');
const Brain = require('../public/js/brain.js');
const D = path.join(__dirname, '../public/data/');
const b = Brain.create({ profile: JSON.parse(fs.readFileSync(D + 'profile.json')), projects: JSON.parse(fs.readFileSync(D + 'projects.json')), certificates: JSON.parse(fs.readFileSync(D + 'certificates.json')) });
const qs = process.argv.slice(2).length ? process.argv.slice(2) : ['hi', 'what projects have you built', 'do you know react', 'how can I contact you'];
let ctx = { name: 'Tester' };
qs.forEach(q => { const r = b.answer(q, ctx); ctx = Object.assign(ctx, r.ctx); console.log('\nQ: ' + q + '\nA: ' + r.text); });
