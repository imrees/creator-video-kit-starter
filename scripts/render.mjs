// Creator Video Kit: render a Remotion video in pieces that can be resumed.
//
//   node kit/render.mjs --comp Short --out "/full/path/2026-01-01-name-face-short-v1.mp4"
//
// Run it in the project folder. Options:
//   --entry src/index.ts   the Remotion entry file
//   --budget 150           stop cleanly after about this many seconds and say "run again" (0 = no limit).
//                          A Claude chat allows about three minutes a step, so keep 150 there; in Claude Code use 0.
//   --piece 300            frames in one piece
//   --audio comp           comp = the sound the composition itself makes (default), none, or a file to use instead
//   --crf 16  --scale 1  --props props.json  --concurrency N
//                          with grain in the picture use --crf 21: noise does not compress, and at 16 a
//                          23-minute video came out at 7.4 GB
//   --draft                a quick version to WATCH before the full render: half size, --crf 30, its own pieces and
//                          a "-draft" file name. The composition gets the prop draft: true (skip the grain if you like).
//                          The user watches it once and gives notes on timing; a storyboard cannot show timing.
//   --keep-before 12000    after a change that touches nothing before this frame, keep the finished pieces before it
//                          instead of throwing everything away (a fix near the end of a long video takes minutes)
// Each finished piece is kept in out/.pieces-<comp>/, so a run that stops (or is stopped) loses one piece at most.
// When the sources change, the old pieces are thrown away (see --keep-before). Every piece says how long is left.
// The last line printed starts with KIT_RENDER and says "more" (run the same command again) or "done".
//
// The sound is encoded with Apple's AAC encoder (aac_at) where ffmpeg has it: ffmpeg's own "aac" made clicks up to
// +7.4 dB on a voice. Without aac_at it uses "aac" with the twoloop coder at 320k, and `sound.mjs master` checks.
import fs from 'node:fs';
import path from 'node:path';
import {args, ensureBundle, fail, fromProject, loadKitEnv, probe, run} from './lib.mjs';

const t0 = Date.now();
const o = args({entry: 'src/index.ts', budget: '150', piece: '300', audio: 'comp', crf: '16', scale: '1'});
if (!o.comp || !o.out) fail('usage: node kit/render.mjs --comp <id> --out <file.mp4> [--budget 150] [--audio comp|none|file] [--draft]', 2);
const draft = !!o.draft;
if (draft) { o.scale = '0.5'; o.crf = '30'; }
const out = path.resolve(draft ? String(o.out).replace(/(\.mp4)?$/i, (m) => '-draft' + (m || '.mp4')) : String(o.out));
if (fs.existsSync(out) && !o.overwrite) fail(`${out} exists already. Pick the next version number; the kit never writes over a finished video.`, 2);
const budget = Number(o.budget) * 1000;
const elapsed = () => Date.now() - t0;
loadKitEnv();

const work = path.resolve('out', `.pieces-${o.comp}${draft ? '-draft' : ''}`);
const {serveUrl, hash} = await ensureBundle(String(o.entry), work);
const {renderMedia, selectComposition} = await fromProject('@remotion/renderer');
const inputProps = {...(o.props ? JSON.parse(fs.readFileSync(String(o.props), 'utf8')) : {}), ...(draft ? {draft: true} : {})};
const encoders = String(run('ffmpeg', ['-hide_banner', '-encoders'], {allowFail: true}).stdout);
const aac = encoders.includes(' aac_at ') ? ['-c:a', 'aac_at', '-b:a', '256k'] : ['-c:a', 'aac', '-aac_coder', 'twoloop', '-b:a', '320k'];
const composition = await selectComposition({serveUrl, id: String(o.comp), inputProps});
const total = composition.durationInFrames, fps = composition.fps;

const stateFile = path.join(work, 'state.json');
let state = fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : null;
const sig = [hash, total, o.piece, o.crf, o.scale, o.audio === 'comp' ? 'comp' : 'x'].join('|');
if (!state || state.sig !== sig) {
  const size = Math.max(30, Number(o.piece)); const pieces = [];
  for (let a = 0; a < total; a += size) pieces.push([a, Math.min(total, a + size) - 1]);
  const keepBefore = o['keep-before'] !== undefined ? Number(o['keep-before']) : -1, kept = [];
  for (const f of fs.readdirSync(work)) {
    const m = /^(v|a)-(\d+)\./.exec(f); if (!m) continue;
    const i = Number(m[2]), old = state?.pieces?.[i], now = pieces[i];
    if (keepBefore > 0 && old && now && old[0] === now[0] && old[1] === now[1] && now[1] < keepBefore) { kept.push(f); continue; }
    fs.rmSync(path.join(work, f));
  }
  if (keepBefore > 0) console.log(`kept ${kept.length} finished piece files before frame ${keepBefore}`);
  state = {sig, pieces, rate: state?.rate ?? null};
}
const save = () => fs.writeFileSync(stateFile, JSON.stringify(state));
save();

const name = (kind, i, ext) => path.join(work, `${kind}-${String(i).padStart(4, '0')}.${ext}`);
const wantAudio = o.audio === 'comp';
const jobs = [];
state.pieces.forEach((p, i) => {
  if (!fs.existsSync(name('v', i, 'mp4'))) jobs.push({kind: 'v', i, p});
  if (wantAudio && !fs.existsSync(name('a', i, 'wav'))) jobs.push({kind: 'a', i, p});
});
const base = {composition, serveUrl, inputProps, logLevel: 'error', ...(o.concurrency ? {concurrency: Number(o.concurrency)} : {})};
let did = 0;
for (const j of jobs) {
  const frames = j.p[1] - j.p[0] + 1;
  // Video pieces are the slow ones; sound pieces take a few seconds.
  const guess = j.kind === 'v' ? (state.rate ? (frames / state.rate) * 1000 : 0) : 8000;
  if (budget && did > 0 && elapsed() + guess > budget) break;
  if (budget && did === 0 && state.rate && elapsed() + guess > budget * 1.15) {
    fail(`one piece needs about ${Math.round(guess / 1000)} s, more than the budget. Run again with a smaller --piece (for example ${Math.max(30, Math.floor(state.rate * Number(o.budget) * 0.6))}).`, 2);
  }
  const final = j.kind === 'v' ? name('v', j.i, 'mp4') : name('a', j.i, 'wav');
  const tmp = final.replace(/\.(mp4|wav)$/, '.part.$1');
  const s = Date.now();
  if (j.kind === 'v') {
    await renderMedia({...base, codec: 'h264', frameRange: j.p, muted: true, crf: Number(o.crf), scale: Number(o.scale), pixelFormat: 'yuv420p', outputLocation: tmp});
    state.rate = frames / ((Date.now() - s) / 1000);
  } else {
    await renderMedia({...base, codec: 'wav', frameRange: j.p, outputLocation: tmp});
    // A sound piece must be exactly as long as its frames, to the sample. A few samples over, piece after piece,
    // would walk the voice away from the lips over a long video.
    const want = Math.round((frames / composition.fps) * 48000), fit = tmp.replace(/\.part\.wav$/, '.fit.wav');
    run('ffmpeg', ['-v', 'error', '-y', '-i', tmp, '-af', `aresample=48000,apad=whole_len=${want},atrim=end_sample=${want}`, '-c:a', 'pcm_s16le', fit]);
    fs.renameSync(fit, tmp);
  }
  fs.renameSync(tmp, final); did++; save();
  const vLeft = state.pieces.reduce((n, p, k) => n + (fs.existsSync(name('v', k, 'mp4')) ? 0 : p[1] - p[0] + 1), 0);
  const eta = state.rate ? Math.round(vLeft / state.rate) : null;
  console.log(`piece ${j.kind}${j.i + 1}/${state.pieces.length} (${frames} frames, ${((Date.now() - s) / 1000).toFixed(1)} s)` + (eta !== null ? `, about ${eta >= 90 ? Math.round(eta / 60) + ' min' : eta + ' s'} of picture left` : ''));
}
const left = state.pieces.reduce((n, _, i) => n + (fs.existsSync(name('v', i, 'mp4')) ? 0 : 1) + (wantAudio && !fs.existsSync(name('a', i, 'wav')) ? 1 : 0), 0);
if (left > 0) {
  const vLeft = state.pieces.reduce((n, p, k) => n + (fs.existsSync(name('v', k, 'mp4')) ? 0 : p[1] - p[0] + 1), 0);
  console.log('KIT_RENDER ' + JSON.stringify({status: 'more', pieces_left: left, pieces: state.pieces.length, frames_per_second: state.rate && Number(state.rate.toFixed(1)),
    minutes_left: state.rate ? Number((vLeft / state.rate / 60).toFixed(1)) : null, say: 'run the same command again; tell the user about how long is left'}));
  process.exit(0);
}

// Join. Picture pieces are joined without re-encoding; sound is joined as plain PCM and encoded once.
const list = (kind, ext) => { const f = path.join(work, `${kind}.txt`); fs.writeFileSync(f, state.pieces.map((_, i) => `file '${name(kind, i, ext).replace(/'/g, "'\\''")}'`).join('\n')); return f; };
const video = path.join(work, 'video.mp4');
run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list('v', 'mp4'), '-c', 'copy', video]);
fs.mkdirSync(path.dirname(out), {recursive: true});
if (wantAudio) {
  const wav = path.join(work, 'audio.wav');
  run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list('a', 'wav'), '-c', 'copy', wav]);
  // No -shortest here: it cuts the last frames of the picture.
  run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...aac, '-movflags', '+faststart', out]);
} else if (o.audio === 'none') {
  run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-c', 'copy', '-movflags', '+faststart', out]);
} else {
  if (!fs.existsSync(String(o.audio))) fail(`sound file not found: ${o.audio}`, 2);
  run('ffmpeg', ['-v', 'error', '-y', '-i', video, '-i', String(o.audio), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', ...aac, '-movflags', '+faststart', out]);
}
const info = probe(out);
const v = info.streams.find((s) => s.codec_type === 'video'), a = info.streams.find((s) => s.codec_type === 'audio');
const frames = Number(v?.nb_frames ?? 0);
const report = {status: 'done', file: out, frames, expected_frames: total, fps, seconds: Number(Number(info.format.duration).toFixed(2)), size: `${v?.width}x${v?.height}`, sound: a ? `${a.codec_name}, starts at ${Number(a.start_time).toFixed(3)} s` : 'none'};
if (frames !== total) report.warning = `the file has ${frames} frames, the composition has ${total}`;
if (a) report.sound_encoder = aac[1];
if (draft) report.draft = 'half size, for watching only: ask the user to watch it once and note anything about timing';
const mbps = (Number(info.format.bit_rate) || 0) / 1e6, lines = Number(v?.height) || 1080;
if (!draft && mbps > 30 * (lines / 1080) ** 2) report.big = `${mbps.toFixed(0)} Mbit/s: grain or noise. Render again with --crf 21 before uploading.`;
if (!draft && !fs.existsSync(path.resolve('checks', 'facts.json'))) report.facts = 'no checks/facts.json in this project: if anyone speaks in this video, the fact check (the guide\'s part 15) was skipped. Run it and tell the user what it found before you hand the file over.';
console.log('KIT_RENDER ' + JSON.stringify(report));
