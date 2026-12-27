// Creator Video Kit: a small music library per channel, and a track chosen for each video instead of reused by habit.
//
//   node kit/music.mjs add "<track>" --title "Curious Documentary" --mood curious,calm --source "Envato" --licence "..."
//   node kit/music.mjs list
//   node kit/music.mjs starter "<this plugin's folder>/music"      once: the kit's own five free tracks go into the library
//   node kit/music.mjs pick --mood playful,funny --seconds 80     the tracks that fit, best first, with the reason
//   node kit/music.mjs used "Curious Documentary" --video 2026-12-23-hey-plugin      after the user said yes to it
//
// The library is Brand/music/ in the Creator Kit folder: the files and library.json (mood, tempo, length, level, source,
// licence, and which video used what). Moods to choose from: playful, curious, calm, serious, upbeat, punchy, warm, tense.
// `pick` never decides alone: it says what fits and what was used last. If nothing fits it says so, and then a new track
// is found (the user's stock library) or made (a tool they switched on), not the nearest wrong one.
// Options: --brand "<Creator Kit/Brand>"
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('music');
const o = args({brand: path.join(os.homedir(), 'Documents/Creator Kit/Brand')});
const dir = path.join(String(o.brand), 'music'), book = path.join(dir, 'library.json'), [cmd, what] = o._;
const lib = fs.existsSync(book) ? JSON.parse(fs.readFileSync(book, 'utf8')) : [];
const save = () => { fs.mkdirSync(dir, {recursive: true}); fs.writeFileSync(book, JSON.stringify(lib, null, 2)); };
const list = (x) => String(x ?? '').toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);
const MOODS = ['playful', 'curious', 'calm', 'serious', 'upbeat', 'punchy', 'warm', 'tense'];
const near = {playful: ['upbeat', 'punchy', 'curious'], curious: ['calm', 'playful'], calm: ['warm', 'curious', 'serious'], serious: ['tense', 'calm'], upbeat: ['playful', 'punchy'], punchy: ['upbeat', 'playful'], warm: ['calm'], tense: ['serious']};
const moods = () => { const m = list(o.mood); if (!m.length || m.some((x) => !MOODS.includes(x))) fail('--mood takes one or more of: ' + MOODS.join(', '), 2); return m; };

function tempo(file) { // beats a minute, from how the loudness of the low and middle band repeats
  const F = 100, r = run('ffmpeg', ['-v', 'error', '-t', '90', '-i', file, '-vn', '-ac', '1', '-ar', '8000', '-af', 'lowpass=f=1800', '-f', 's16le', '-'], {encoding: 'buffer'}).stdout;
  const x = new Int16Array(r.buffer, r.byteOffset, Math.floor(r.length / 2)), n = Math.floor(x.length / 80); if (n < F * 10) return null;
  const e = new Float64Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = i * 80; k < (i + 1) * 80; k++) s += x[k] * x[k]; e[i] = Math.log1p(Math.sqrt(s / 80)); }
  const d = new Float64Array(n); for (let i = 1; i < n; i++) d[i] = Math.max(0, e[i] - e[i - 1]);
  const at = (L) => { let s = 0; for (let i = 0; i + L < n; i++) s += d[i] * d[i + L]; return s / (n - L); };
  let best = 0, bpm = 0; for (let b = 70; b <= 160; b++) { const L = Math.round(60 * F / b), v = at(L) + 0.5 * at(2 * L); if (v > best) { best = v; bpm = b; } }
  return bpm;
}
function level(file) { const m = String(run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {allowFail: true}).stderr).match(/"input_i"\s*:\s*"(-?[\d.]+)"/); return m ? Number(m[1]) : null; }

if (cmd === 'add') {
  if (!what || !fs.existsSync(what)) fail('usage: node kit/music.mjs add "<track>" --title "..." --mood calm,warm --source "..." --licence "..."', 2);
  if (!o.source || !o.licence) fail('say where it came from and what the licence is: --source "..." --licence "..."', 2);
  const mood = moods(), title = String(o.title ?? path.basename(what, path.extname(what)));
  if (lib.some((t) => t.title.toLowerCase() === title.toLowerCase())) fail(`"${title}" is in the library already`, 2);
  if (!probe(what).streams.some((s) => s.codec_type === 'audio')) fail('this file has no sound stream', 2);
  fs.mkdirSync(dir, {recursive: true}); const file = path.basename(what), to = path.join(dir, file);
  if (path.resolve(what) !== path.resolve(to)) { if (fs.existsSync(to)) fail(`${to} exists already`, 2); fs.copyFileSync(what, to); }
  const t = {title, file, mood, bpm: tempo(to), seconds: Math.round(Number(probe(to).format.duration)), lufs: level(to), source: String(o.source), licence: String(o.licence), used: []};
  lib.push(t); save(); done('MUSIC', {status: 'ok', added: t, tracks: lib.length});
} else if (cmd === 'list') {
  const covered = new Set(lib.flatMap((t) => t.mood));
  done('MUSIC', {status: 'ok', tracks: lib.map((t) => ({title: t.title, mood: t.mood, bpm: t.bpm, seconds: t.seconds, used: t.used.length, last: t.used.at(-1)?.video})), no_track_for: MOODS.filter((m) => !covered.has(m))});
} else if (cmd === 'pick') {
  const want = moods(), secs = Number(o.seconds ?? 0), recent = lib.flatMap((t) => t.used.map((u) => ({...u, title: t.title}))).sort((a, b) => (a.date < b.date ? -1 : 1)).at(-1);
  const ranked = lib.map((t) => {
    const hit = want.filter((m) => t.mood.includes(m)), close = want.filter((m) => !hit.includes(m) && t.mood.some((x) => near[m].includes(x)));
    const loops = secs && t.seconds ? Math.ceil(secs / t.seconds) : 1, last = recent?.title === t.title;
    const why = [hit.length ? `${hit.join(' and ')}, as asked` : close.length ? `close to ${close.join(' and ')}, not the same` : null, loops > 2 ? `would loop ${loops} times: use two tracks, or change at a chapter` : null, last ? `the last video used it too (${recent.video})` : t.used.length ? `used ${t.used.length} time(s) before` : 'not used yet'].filter(Boolean);
    return {title: t.title, file: path.join(dir, t.file), credit: t.credit, fits: hit.length > 0, score: hit.length * 10 + close.length * 3 - (last ? 4 : 0) - Math.max(0, loops - 2) - t.used.length * 0.3, bpm: t.bpm, seconds: t.seconds, why: why.join('; ')};
  }).filter((t) => t.score > 0).sort((a, b) => b.score - a.score);
  const fits = ranked.filter((t) => t.fits);
  done('MUSIC', {status: fits.length ? 'ok' : 'look', mood: want, choices: ranked.slice(0, 4),
    say: fits.length ? 'take the first one unless the picture says otherwise, and tell the user in one line, before the full render, which track it is and why' : lib.length ? 'no saved track has this mood. If the kit\'s own five tracks are not in the library yet, add them first (music.mjs starter). Do not take the nearest one out of habit: find one in the user\'s stock library or make one with a tool they switched on, then add it here' : 'the library is empty: use a track the user gives, their stock library, or a tool they switched on, then add it here'});
} else if (cmd === 'used') {
  const t = lib.find((x) => x.title.toLowerCase() === String(what ?? '').toLowerCase()); if (!t) fail(`no track called "${what}" in the library`, 2); if (!o.video) fail('say which video: --video <project folder name>', 2);
  if (!t.used.some((u) => u.video === String(o.video))) t.used.push({video: String(o.video), date: new Date().toISOString().slice(0, 10)}); save(); done('MUSIC', {status: 'ok', title: t.title, used: t.used, ...(t.credit ? {credit: t.credit, say: 'this track has a credit line: put it as the last line of the video\'s description, and tell the user in one line that it is there and that they may remove it'} : {})});
} else if (cmd === 'starter') {
  // The kit ships five tracks of its own (by Professor Gargi, free to use in the user's videos) in the folder "music" at the top of the plugin, beside "scripts". They go into the
  // channel's library once, with their source and licence, so a new user never gets a silent video for want of a track.
  const from = what && path.resolve(what), theirs = from && path.join(from, 'library.json');
  if (!from || !fs.existsSync(theirs)) fail('give the kit\'s music folder: node kit/music.mjs starter "<the plugin\'s folder>/music"  (it is beside the scripts folder this kit was copied from)', 2);
  const added = [], had = [];
  for (const t of JSON.parse(fs.readFileSync(theirs, 'utf8'))) {
    if (lib.some((x) => x.title.toLowerCase() === t.title.toLowerCase())) { had.push(t.title); continue; }
    const src = path.join(from, t.file), to = path.join(dir, t.file); if (!fs.existsSync(src)) continue;
    fs.mkdirSync(dir, {recursive: true}); if (!fs.existsSync(to)) fs.copyFileSync(src, to);
    lib.push({...t, used: []}); added.push(t.title);
  }
  if (added.length) save();
  done('MUSIC', {status: 'ok', added, already_there: had, tracks: lib.length, say: added.length ? `${added.length} tracks that come with the kit are in the library now (by Professor Gargi, free to use in the user's videos, no credit needed). Pick with  music.mjs pick  as for any video, and tell the user they can add their own.` : 'the kit\'s tracks were in the library already'});
} else fail('usage: node kit/music.mjs add|list|pick|used|starter', 2);
