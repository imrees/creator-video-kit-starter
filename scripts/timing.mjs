// Creator Video Kit: timing checks a storyboard cannot show. Run before the draft render and again before the full one.
//
//   node kit/timing.mjs --timeline out/timeline.json --words out/words-video.json [--screen out/plan.json]
//
// timeline.json is written by the project from the same numbers the video uses (keep them in src/config.ts and dump
// them with a few lines of node), all in frames on the video's clock:
//   {"fps": 30, "cards": [{"name": "ChapterCard 3", "from": 2400, "to": 2470, "full": true}, {"name": "KeyLine", ...}],
//    "parts": [{"from": 0, "layout": "face"}, {"from": 300, "layout": "split"}, ...]}
// "full": true marks anything that covers the whole picture (a chapter card, a comparison, an end card).
// words: `sound.mjs words` output, moved onto the video's clock (Stage's wordsOnVideo), as {"words": [{w, s, e}]}.
// screen: `watch.mjs screen` output with --out, moved onto the video's clock the same way, for its "typing" list.
//
// It finds: a full-screen graphic over words being said (the viewer loses the sentence); the screen leaving the
// picture while the person is still typing or within a second and a half after; anything with words on it held for
// less than a second and a half; a card that starts in the middle of a sentence.
import fs from 'node:fs';
import {args, done, fail, guard} from './lib.mjs';

guard('timing');
const o = args({});
if (!o.timeline || !o.words) fail('usage: node kit/timing.mjs --timeline timeline.json --words words.json [--screen plan.json]', 2);
const T = JSON.parse(fs.readFileSync(String(o.timeline), 'utf8')), fps = Number(T.fps ?? 30);
const words = (JSON.parse(fs.readFileSync(String(o.words), 'utf8')).words ?? []).map((w) => ({w: w.w ?? w.t, s: w.s, e: w.e ?? w.s + 0.3}));
const screen = o.screen ? JSON.parse(fs.readFileSync(String(o.screen), 'utf8')) : null;
const sec = (f) => f / fps, at = (s) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const found = [];
const said = (a, b) => words.filter((w) => w.e > a + 0.05 && w.s < b - 0.05);
for (const c of T.cards ?? []) {
  const a = sec(c.from), b = sec(c.to);
  if (b - a < 1.5) found.push({at: at(a), what: c.name, problem: `on screen ${(b - a).toFixed(1)} s: too short to read (1.5 s at least)`});
  if (c.full) {
    const over = said(a, b);
    if (over.length) found.push({at: at(a), what: c.name, problem: `covers words being said: "${over.map((w) => w.w).join(' ')}"`, try: 'start it after the sentence ends, over a pause or a hold (Stage holds), or shorten it'});
  } else {
    const mid = words.find((w) => w.s < a - 0.05 && w.e > a + 0.05);
    if (mid && c.start !== 'on-word') { const i = words.indexOf(mid); if (i > 0 && i + 1 < words.length && !/[.!?]$/.test(words[i - 1].w)) found.push({at: at(a), what: c.name, problem: `starts in the middle of "${words.slice(Math.max(0, i - 3), i + 3).map((w) => w.w).join(' ')}"`, try: 'start it on the word it shows, or at the start of the sentence (mark it start: "on-word" if that is meant)'}); }
  }
}
if (screen?.typing?.length) {
  const parts = [...(T.parts ?? [])].sort((x, y) => x.from - y.from);
  const shows = (l) => l === 'split' || l === 'screen' || l === 'half';
  for (const ty of screen.typing) {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i], s = sec(p.from), e = i + 1 < parts.length ? sec(parts[i + 1].from) : Infinity;
      if (!shows(p.layout) && s < ty.to + 1.5 && e > ty.from) found.push({at: at(Math.max(s, ty.from)), what: `layout ${p.layout}`, problem: `the screen is not in the picture while the person types (typing ${ty.at ?? `${at(ty.from)}-${at(ty.to)}`})`, try: 'keep the screen (split or screen with crop) until 1.5 s after the typing ends'});
    }
  }
}
done('TIMING', {status: found.length ? 'look' : 'ok', problems: found, checked: {cards: (T.cards ?? []).length, parts: (T.parts ?? []).length, words: words.length, typing: screen?.typing?.length ?? 0},
  say: found.length ? 'fix each one before rendering; every one of these was a note from a real viewer on a real video' : 'no card covers speech, the screen stays while typing, everything stays long enough to read'});
process.exit(found.length ? 1 : 0);
