// Creator Video Kit: the facts said in a video, checked before the cuts are offered.
//
//   node kit/facts.mjs checks/facts.json            is every claim looked up? prints them, the wrong ones first
//   node kit/facts.mjs checks/facts.json --final    before the full render: has the user decided on each problem?
//
// You (Claude) write facts.json from the transcript: every claim a viewer could look up (a number, a date, a name, what a
// product or a company does), and look each one up. A claim about the speaker's own life or taste is not on the list.
//   {"claims": [{"at": "1:12", "said": "the words as spoken", "claim": "what it states, in plain words",
//     "status": "correct" | "wrong" | "not verified",
//     "source": "https://...",                       needed for correct and wrong: the page you read, not one you remember
//     "right": "what the source says",               needed for wrong
//     "heard": true,                                 only when the transcript itself may have misheard the words
//     "choice": "note on screen" | "cut" | "record again" | "keep"}]}      the user's decision, for the last two kinds
//                ("note on screen": the claim stays and a short fact-check note appears with it, light in a light video)
// "Not verified" means no reliable page was found. It is not "wrong", and the user is told so.
import fs from 'node:fs';
import path from 'node:path';
import {args, done, fail, guard} from './lib.mjs';

guard('facts');
const o = args({}), file = o._[0];
if (!file || !fs.existsSync(file)) fail('usage: node kit/facts.mjs checks/facts.json [--final]', 2);
const claims = JSON.parse(fs.readFileSync(file, 'utf8')).claims;
if (!Array.isArray(claims)) fail('facts.json needs a list called "claims" (an empty one when nothing in the video can be looked up)', 2);
const KINDS = ['wrong', 'not verified', 'correct'], CHOICES = ['note on screen', 'correct on screen', 'cut', 'record again', 'keep'], bad = [];
claims.forEach((c, i) => {
  const n = `claim ${i + 1} (${c.at ?? 'no time'})`, link = /^https?:\/\/\S+\.\S+/.test(String(c.source ?? ''));
  if (!c.at || !c.said || !c.claim) bad.push(`${n}: needs "at", "said" and "claim"`);
  if (!KINDS.includes(c.status)) bad.push(`${n}: "status" must be correct, wrong or not verified`);
  if (['wrong', 'correct'].includes(c.status) && !link) bad.push(`${n}: "${c.status}" without the page that says so. Give the link, or call it not verified.`);
  if (c.status === 'wrong' && !c.right) bad.push(`${n}: say what the source says instead ("right")`);
  if (c.choice && !CHOICES.includes(c.choice)) bad.push(`${n}: "choice" must be ${CHOICES.join(', ')}`);
});
const sorted = [...claims].sort((a, b) => KINDS.indexOf(a.status) - KINDS.indexOf(b.status)), open = sorted.filter((c) => c.status !== 'correct'), undecided = open.filter((c) => !c.choice);
const md = ['# Facts said in this video', '', ...sorted.map((c) => `- **${String(c.status).toUpperCase()}** at ${c.at}: "${c.said}"${c.heard ? ' (the transcript may have misheard this)' : ''}${c.right ? `. The source says: ${c.right}` : ''}${c.source ? ` (${c.source})` : ''}${c.choice ? `. Decided: ${c.choice}` : ''}`)].join('\n');
fs.writeFileSync(path.join(path.dirname(file), 'facts.md'), md + '\n');
const stop = bad.length || (o.final && undecided.length);
done('FACTS', {status: stop || undecided.length ? 'look' : 'ok', claims: claims.length, wrong: claims.filter((c) => c.status === 'wrong').length, not_verified: claims.filter((c) => c.status === 'not verified').length, fix_the_list: bad,
  show_the_user: open.map((c) => ({at: c.at, said: c.said, status: c.status, right: c.right, source: c.source, choice: c.choice ?? null})),
  say: bad.length ? 'the list is not finished: fix these first' : undecided.length ? 'show these to the user before you offer any cut, the wrong ones first, each with a menu: Cut it / Correct it on screen / Record it again / Keep it. They decide; change nothing without telling them.' : claims.length ? 'every claim is checked and every problem is decided' : 'nothing in this video can be looked up'});
if (stop) process.exit(1);
