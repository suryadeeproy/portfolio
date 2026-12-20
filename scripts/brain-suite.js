// Regression suite for the chatbot:  npm run test:suite
// Each case = [question, regex the answer must match]. Add your own lines as you teach the bot new things.
const fs = require('fs'), path = require('path');
const Brain = require('../public/js/brain.js');
const D = path.join(__dirname, '../public/data/');
const rd = f => JSON.parse(fs.readFileSync(D + f));
const b = Brain.create({ profile: rd('profile.json'), projects: rd('projects.json'), certificates: rd('certificates.json') });
const CASES = [
  ['hi', /assistant/i], ['who are you', /AI assistant/i], ['kya karte ho', /Surya Deep Roy/],
  ['projcts u made', /COSMOS[\s\S]*Whisper/], ['what projects have you built', /COSMOS[\s\S]*AutoValue/],
  ['tell me about cosmos', /root cause/i], ['cosmoss tech stack', /FastAPI/], ['how does autovalue work', /Random Forest/i],
  ['which project uses machine learning', /COSMOS[\s\S]*AutoValue/], ['any NLP work', /Whisper/],
  ['what is your latest project', /haven't put dates/], ['are your projects deployed', /4 of my 4/],
  ['which certificate is best', /Programming in Java[\s\S]*Data Analysis Using Python[\s\S]*Fundamentals/],
  ['top certificates', /Programming in Java/], ['how many certificates do you have', /6 certificates/],
  ['can i verify them', /verify/i], ['verify your ibm certificate', /credly/i], ['highest certificate score', /99%/],
  ['most recent certificate', /certificate is/i], ['do you have a google certificate', /Google/],
  ['are you a good fit for data analyst role', /Data Analyst[\s\S]*Pandas/], ['are you suitable for a python developer role', /Python/],
  ['which project should I look at for ML internship', /Machine Learning/], ['why should we hire you for full stack', /Full-Stack/],
  ['what did you do at RB Web Solution', /Online Trainer/], ['how many students do you teach', /10 students/],
  ['what do you teach', /Data Analysis/], ['have you done any internship', /formal internship/],
  ['when will you graduate', /2028/], ['whats your cgpa', /8\.07/], ['which college do you study in', /Asansol Engineering/],
  ['class 12 marks', /72\.6/], ['are you a fresher', /internships/i],
  ['are you free to join immediately', /internships and entry-level/], ['are you open to remote work', /remote|relocation/i],
  ['can you work in a team', /haven't described a formal team/], ['are you a good communicator', /live online/],
  ['do you have leadership experience', /won't claim/], ['problem solving skills', /LeetCode/],
  ['do you know pyhton', /Python/], ['do you know react', /React/], ['do you know docker', /Docker/], ['do you know rust', /isn't in my current toolkit/],
  ['what did you learn from whisper', /won't invent/], ['why did you build cosmos', /Evidence in/],
  ['how can I contact you', /@gmail\.com/], ['your phone number', /9382656653/], ['can i download your resume', /Resume/i],
  ['tell me about yourself in 2 lines', /third-year/], ['what are your hobbies', /haven't shared|my notes/i],
  ['tell me about cosmos and what is your cgpa', /root cause[\s\S]*8\.07/], ['what is the weather today', /outside what I can help/],
  ['tech used across all projects', /Python/], ['what is your tech stack', /Languages/]
];
let fail = 0, ctx = { name: 'Tester' };
CASES.forEach(([q, re]) => {
  const r = b.answer(q, Object.assign({}, ctx)); ctx = Object.assign(ctx, r.ctx);
  const ok = re.test(r.text);
  if (!ok) { fail++; console.log('FAIL  ' + q + '\n      -> ' + r.text.replace(/\n/g, ' ').slice(0, 220)); }
});
console.log((CASES.length - fail) + '/' + CASES.length + ' passed');
process.exit(fail ? 1 : 0);
