// Creator Video Kit: checks on sound that need no ears, only numbers.
//
//   node kit/sound.mjs clock    <media>                         where the sound starts against the picture
//   node kit/sound.mjs words    <media> --out words.json        every word with its time, on the picture's clock
//                                       (without --out it goes to <dir>/words/words.json; give each run its own --dir
//                                       or --out, or two runs overwrite each other)
//   node kit/sound.mjs cuts     <media> --keep "3.40-5.40,5.83-6.70"      does any cut land inside a word?
//                                       (or --keep-frames "102-162,175-201" --fps 30); add --words words.json (from
//                                       `words` on the same file) and only cuts inside a heard word are reported
//   node kit/sound.mjs check    <cut video> --captions captions.json      is every caption on its word?
//   node kit/sound.mjs repeats  <cut video>                       is a word or a phrase said twice (a retake left in)?
//                                       also lists "hidden": speech the transcriber skipped (where retakes hide)
//   node kit/sound.mjs removed  <raw take> --keep "..." [--words raw-words.json]   which words does each cut take out?
//                                       a cut that takes out words said only once has probably lost a word
//   node kit/sound.mjs loudness <media>
//   node kit/sound.mjs echo     <test take or recorded call>      is the other person in the recording twice?
//                                       (a call without headphones: once from the computer, once from the speakers)
//   node kit/sound.mjs bed      <file with the voice> <music file>   the two numbers for <Bed under open>
//   node kit/sound.mjs master   <video> --out <file.mp4>            bring it to -14 LUFS and prove the peak after encoding
//   node kit/sound.mjs lipsync  <video with the face in it> [--from 60 --to 150] [--region 0.3,0.4,0.4,0.45]
//   node kit/sound.mjs light    <camera video or picture> [--at 2]  is the main light behind the person?
//
// Why "the picture's clock": in many recordings the sound stream starts a little after the picture
// (0.22 s in the take that taught us this). A plain .wav drops that gap, so times measured on it sit early,
// and every cut and caption made from them is early too. Everything here puts the gap back first.
//
// "words" and "check" transcribe with faster-whisper through whisper_fw.py (python3). The other commands need
// only ffmpeg. captions.json: [{"t": "three", "s": 1.23}, ...]  (the word shown, and the second it appears).
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('sound');
const end = (code, data) => { done('SOUND', data); process.exit(code); };

const RATE = 16000, HOP = 320; // 20 ms steps
const o = args({model: 'small.en', dir: 'out/sound'});
const [cmd, media] = o._;
if (!cmd || !media) fail('usage: node kit/sound.mjs clock|words|cuts|check|repeats|removed|loudness|echo|bed|master|lipsync|light <media> [options]', 2);
if (!fs.existsSync(media)) fail(`file not found: ${media}`, 2);

function clock(file) {
  const info = probe(file);
  const v = info.streams.find((s) => s.codec_type === 'video'), a = info.streams.find((s) => s.codec_type === 'audio');
  if (!a) fail('this file has no sound stream', 2);
  const vs = Number(v?.start_time ?? 0) || 0, as = Number(a.start_time ?? 0) || 0;
  return {video_start: vs, audio_start: as, offset: Number((as - vs).toFixed(5)), seconds: Number(info.format.duration)};
}
// Mono 16 kHz samples laid on the picture's clock: sample 0 is the first frame of the picture.
function samples(file, c) {
  const pre = c.offset < 0 ? ['-ss', String(-c.offset)] : [];
  const delay = c.offset > 0 ? `adelay=${Math.round(c.offset * 1000)}:all=1,` : '';
  const r = run('ffmpeg', ['-v', 'error', ...pre, '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-af', `${delay}aresample=${RATE}`, '-f', 's16le', '-'], {encoding: 'buffer'});
  const b = r.stdout; return new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
}
function levels(pcm) {
  const n = Math.floor(pcm.length / HOP), db = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let j = i * HOP; j < (i + 1) * HOP; j++) s += pcm[j] * pcm[j]; db[i] = 10 * Math.log10(s / HOP + 1); }
  const sorted = Float32Array.from(db).sort();
  const floor = sorted[Math.floor(n * 0.1)], speech = sorted[Math.floor(n * 0.9)];
  return {db, floor, speech, threshold: floor + Math.max(6, 0.3 * (speech - floor))};
}
function quiet(L, minSeconds) {
  const out = []; let start = -1;
  for (let i = 0; i <= L.db.length; i++) {
    const q = i < L.db.length && L.db[i] < L.threshold;
    if (q && start < 0) start = i;
    if (!q && start >= 0) { if ((i - start) * HOP / RATE >= minSeconds) out.push([start * HOP / RATE, i * HOP / RATE]); start = -1; }
  }
  return out.map(([a, b]) => [Number(a.toFixed(2)), Number(b.toFixed(2))]);
}
const levelAt = (L, a, b) => { let m = -Infinity; for (let i = Math.max(0, Math.floor(a * RATE / HOP)); i < Math.min(L.db.length, Math.ceil(b * RATE / HOP)); i++) m = Math.max(m, L.db[i]); return m; };
function wav(file, pcm) {
  const h = Buffer.alloc(44); const bytes = pcm.length * 2;
  h.write('RIFF', 0); h.writeUInt32LE(36 + bytes, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(bytes, 40);
  fs.writeFileSync(file, Buffer.concat([h, Buffer.from(pcm.buffer, pcm.byteOffset, bytes)]));
}
// Whisper's word times drift around pauses when it is given a long file. Short pieces, split in the pauses, fix that.
function pieces(pcm, L, dir) {
  const total = pcm.length / RATE, sil = quiet(L, 0.22), marks = [0];
  for (const [a, b] of sil) { const mid = (a + b) / 2; if (mid - marks[marks.length - 1] >= 6 && total - mid >= 2) marks.push(mid); }
  const cuts = [0];
  for (let i = 1; i <= marks.length; i++) {
    const end = i < marks.length ? marks[i] : total; let from = cuts[cuts.length - 1];
    while (end - from > 28) { // no pause for a long stretch: split at the quietest moment
      let best = from + 14, bestDb = Infinity;
      for (let t = from + 10; t < Math.min(end - 2, from + 26); t += 0.02) { const d = levelAt(L, t, t + 0.02); if (d < bestDb) { bestDb = d; best = t; } }
      cuts.push(best); from = best;
    }
    if (i < marks.length) cuts.push(end);
  }
  fs.rmSync(dir, {recursive: true, force: true}); fs.mkdirSync(dir, {recursive: true});
  return cuts.map((a, i) => {
    const b = i + 1 < cuts.length ? cuts[i + 1] : total;
    const file = path.join(dir, `piece-${String(i).padStart(3, '0')}.wav`);
    wav(file, pcm.subarray(Math.round(a * RATE), Math.round(b * RATE)));
    return {file, start: Number(a.toFixed(3)), end: Number(b.toFixed(3))};
  });
}
function transcribe(list, dir) {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const job = path.join(dir, 'pieces.json'); fs.writeFileSync(job, JSON.stringify(list));
  const py = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'import faster_whisper'], {stdio: 'ignore'}).status === 0);
  if (!py) fail('faster-whisper is not installed for python3. Install it with:  python3 -m pip install faster-whisper   (in a chat workspace just run it; on the user\'s own computer ask first). Or transcribe the pieces in ' + dir + ' with another tool and add each piece\'s "start" from pieces.json to its word times.', 4);
  const a = [path.join(here, 'whisper_fw.py'), job, '--model', String(o.model)]; if (o.lang) a.push('--lang', String(o.lang));
  const r = spawnSync(py, a, {encoding: 'utf8', maxBuffer: 1 << 28});
  if (r.status !== 0) fail('transcription failed: ' + String(r.stderr).trim().split('\n').slice(-2).join(' | '));
  return JSON.parse(r.stdout);
}

const norm = (w) => String(w).toLowerCase().replace(/[^\p{L}\p{N}']/gu, '');
const r2 = (x) => Number(x.toFixed(2));

if (cmd === 'light') {
  // One small grey frame. Light behind a person shows as a large burnt-out area with a dark middle.
  const at = String(o.at ?? 1);
  const still = /\.(jpe?g|png|webp)$/i.test(media);
  const r = run('ffmpeg', ['-v', 'error', ...(still ? [] : ['-ss', at]), '-i', media, '-frames:v', '1', '-vf', 'scale=160:90,format=gray', '-f', 'rawvideo', '-'], {encoding: 'buffer', allowFail: true});
  const g = r.stdout; if (!g || g.length < 160 * 90) fail('could not read a frame from this file', 2);
  const med = (a) => { const b = Array.from(a).sort((x, y) => x - y); return b[Math.floor(b.length / 2)]; };
  let burnt = 0; const mid = [], rim = [];
  for (let y = 0; y < 90; y++) for (let x = 0; x < 160; x++) { const v = g[y * 160 + x]; if (v >= 245) burnt++; (x >= 48 && x < 112 && y >= 18 && y < 76 ? mid : rim).push(v); }
  const share = burnt / (160 * 90), m = med(mid), e = med(rim);
  const behind = (share > 0.06 && m < 115) || (e - m > 45);
  const dark = m < 60;
  end(0, {command: 'light', burnt_out_share: Number(share.toFixed(3)), middle: m, around: e, status: behind || dark ? 'look' : 'ok',
    say: behind ? 'the main light is behind the person (a window or a lamp in the picture): the face will be dull and soft. Before a real take, ask them to turn so the light is in front. Footage that already exists: see part 5 of the guide.'
      : dark ? 'the picture is dark: ask for more light in front. Footage that already exists: see part 5 of the guide' : 'the light is fine'});
}

const c = clock(media);
if (cmd === 'clock') {
  const say = c.offset === 0 ? 'sound and picture start together' : `the sound starts ${c.offset} s ${c.offset > 0 ? 'after' : 'before'} the picture: add ${c.offset} to any time measured on sound taken out of this file by other tools`;
  end(0, {command: 'clock', ...c, say});
}
function loudness(file) {
  const r = run('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], {allowFail: true});
  const m = String(r.stderr).match(/\{[^{}]*"input_i"[^{}]*\}/);
  if (!m) fail('could not measure loudness');
  const j = JSON.parse(m[0]);
  return {lufs: Number(j.input_i), true_peak_db: Number(j.input_tp), range: Number(j.input_lra), thresh: Number(j.input_thresh)};
}
if (cmd === 'bed') {
  // How loud to play a music file under this voice. Music files differ by 10 dB and more, so a fixed number is a guess:
  // this measures both and gives the two numbers <Bed> wants.
  const music = o._[2] ?? o.music;
  if (!music || !fs.existsSync(String(music))) fail('usage: node kit/sound.mjs bed <file with the voice> <music file>', 2);
  const v = loudness(media), m = loudness(String(music));
  const gain = (db) => Math.min(1, Number(Math.pow(10, (v.lufs + db - m.lufs) / 20).toFixed(3)));
  end(0, {command: 'bed', voice_lufs: v.lufs, music_lufs: m.lufs, under: gain(-20), open: gain(-8),
    say: `use <Bed under={${gain(-20)}} open={${gain(-8)}} />: the music sits 20 dB under the voice while the person talks, and 8 dB under where you lift it (cards, fast-forwards, the end). Ask the user after the first listen whether the music is too low or too loud, and move "under" a little.`});
}
if (cmd === 'loudness') {
  const m = loudness(media);
  const ok = Math.abs(m.lufs + 14) <= 1.5 && m.true_peak_db <= -1;
  end(0, {command: 'loudness', lufs: m.lufs, true_peak_db: m.true_peak_db, range: m.range, status: ok ? 'ok' : 'look',
    say: ok ? 'about -14 LUFS with the peak under -1: fine for YouTube and the social apps' : 'aim at about -14 LUFS with the true peak under -1: run  sound.mjs master  on the finished file'});
}
if (cmd === 'master') {
  // Loudness is set, the sound is encoded, and then the peak is measured again on the encoded file: some encoders add
  // peaks of their own (ffmpeg's built-in AAC did, by 12 dB, on a real video). Apple's encoder is used where it exists.
  if (!o.out) fail('give the file to write: --out "<file.mp4>"', 2);
  const out = path.resolve(String(o.out));
  if (fs.existsSync(out) && !o.overwrite) fail(`${out} exists already. Pick the next version number.`, 2);
  const target = Number(o.lufs ?? -14), before = loudness(media);
  // A voice with music under it never peaks above 0 dB on its own. When it does, something added clicks (an encoder,
  // a hard cut): limiting them down would only turn them into clicks at full level. Find them and say where.
  if (before.true_peak_db > 0 && !o.force) {
    const raw = run('ffmpeg', ['-v', 'error', '-i', media, '-vn', '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'], {encoding: 'buffer'}).stdout;
    const x = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.length / 4)), w = 240, hits = [];
    for (let i = 0; i + w + 2 < x.length; i += w) { let m = 0, p = 0; for (let k = i; k < i + w; k++) { m = Math.max(m, Math.abs(x[k + 2] - 2 * x[k + 1] + x[k])); p = Math.max(p, Math.abs(x[k])); }
      if (m > 0.6 || p > 0.98) { const t = i / 48000; if (!hits.length || t - hits[hits.length - 1].t > 0.5) hits.push({t, burst: Number(m.toFixed(2)), peak: Number(p.toFixed(3))}); } }
    const at = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${String(Math.floor((t % 1) * 10))}`;
    end(1, {command: 'master', status: 'look', before: {lufs: before.lufs, true_peak_db: before.true_peak_db}, clicks: hits.slice(0, 20).map((h) => ({at: at(h.t), burst: h.burst, peak: h.peak})), clicks_found: hits.length,
      say: 'the sound going in peaks above 0 dB. Look for these moments in the takes first: if they are not there, the render added them (render again with this kit\'s render.mjs, which uses aac_at or twoloop) or a hard cut did (fade the join). Run master again when the peak is under 0, or pass --force to master it anyway.'});
  }
  const enc = String(run('ffmpeg', ['-hide_banner', '-encoders'], {allowFail: true}).stdout).includes(' aac_at ') ? 'aac_at' : 'aac';
  const hasVideo = probe(media).streams.some((x) => x.codec_type === 'video');
  let result = null, tries = [];
  // Plain gain, then a limiter for the few peaks that would go over, then measure and correct. (loudnorm was here before:
  // when the gain it needs would push a peak over the ceiling it switches to a mode that left a 20-second video 2 dB short.)
  const need = target - before.lufs; let pushed = 0;
  for (const ceiling of [-1.5, -3, -5]) {
    let gain = need;
    for (let pass = 0; pass < 4; pass++) {
      const af = `volume=${gain.toFixed(2)}dB,alimiter=limit=${Math.pow(10, ceiling / 20).toFixed(4)}:attack=5:release=80:level=false`;
      run('ffmpeg', ['-v', 'error', '-y', '-i', media, ...(hasVideo ? ['-map', '0:v:0', '-c:v', 'copy'] : []), '-map', '0:a:0', '-af', af, '-ar', '48000', '-c:a', enc, '-b:a', '256k', '-movflags', '+faststart', out]);
      result = loudness(out);
      if (Math.abs(result.lufs - target) <= 0.5 || gain - need >= 6) break;
      gain = Math.min(need + 6, gain + (target - result.lufs));
    }
    pushed = Math.max(0, before.true_peak_db + gain - ceiling);
    tries.push({ceiling, gain_db: r2(gain), lufs: result.lufs, true_peak_db: result.true_peak_db});
    if (result.true_peak_db <= -1) break;
  }
  const ok = result.true_peak_db <= -1 && Math.abs(result.lufs - target) <= 1;
  end(ok ? 0 : 1, {command: 'master', status: ok ? 'ok' : 'look', file: out, encoder: enc, before: {lufs: before.lufs, true_peak_db: before.true_peak_db}, after: {lufs: result.lufs, true_peak_db: result.true_peak_db}, limiter_held_back_db: r2(pushed), tries,
    say: ok ? 'mastered: the picture is untouched, the sound is at the target and the peak was measured after encoding' + (pushed > 6 ? `. A few moments are much louder than the voice (the limiter held them back by ${r2(pushed)} dB): a bang, a key, a sound effect. Lower them in the video if they still stick out` : '')
      : result.true_peak_db > -1 ? 'the peak is still over -1 after encoding: tell the user, and try  --lufs -16'
      : `the voice is still ${r2(Math.abs(result.lufs - target))} dB from the target: a few moments are far louder than the rest (a bang, a key, a sound effect). Find them (the loudest second of the file), lower them in the video, render and master again`});
}
if (cmd === 'lipsync') {
  // Mouths move when sound is made. The change in a small box around the mouth, frame by frame, is lined up against the
  // loudness of the voice at every shift up to two seconds either way. That is done on several stretches of the take
  // separately: when they agree, the shift is real; when they do not, there is no answer. The box must hold the mouth:
  // look at a still first and give it with --region.
  // A short take (under 90 seconds) is measured too, in two or three stretches: a weaker answer, and it says so.
  const F = 25, from = Number(o.from ?? 0), to = Number(o.to ?? Math.min(c.seconds, from + 240)), span = to - from, short = span < 90;
  const snd = o.sound ? path.resolve(String(o.sound)) : media; // the voice, when it is in another file (the screen export)
  if (span < 8) fail('give at least 8 seconds in which the person talks to the camera (90 and more give a sure answer): --from and --to', 2);
  if (!o.region) fail('give the box around the mouth and chin, as shares of the picture: --region x,y,width,height (look at a still of that stretch first; for a face in the middle of the frame it is often about 0.42,0.40,0.16,0.14)', 2);
  const [rx, ry, rw, rh] = String(o.region).split(',').map(Number);
  const W = 64, H = 32, P = W * H;
  const v = run('ffmpeg', ['-v', 'error', '-ss', String(from), '-t', String(span), '-i', media, '-an', '-vf', `fps=${F},crop=iw*${rw}:ih*${rh}:iw*${rx}:ih*${ry},scale=${W}:${H},format=gray`, '-f', 'rawvideo', '-'], {encoding: 'buffer'}).stdout;
  const a = run('ffmpeg', ['-v', 'error', '-ss', String(from), '-t', String(span), '-i', snd, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], {encoding: 'buffer'}).stdout;
  const n = Math.min(Math.floor(v.length / P) - 1, Math.floor(a.length / 2 / 320));
  if (n < F * (short ? 7 : 80)) fail('too little picture or sound in that stretch', 2);
  const move = new Float64Array(n), loud = new Float64Array(n), pcm = new Int16Array(a.buffer, a.byteOffset, Math.floor(a.length / 2));
  for (let i = 0; i < n; i++) {
    let d = 0; for (let k = 0; k < P; k++) d += Math.abs(v[(i + 1) * P + k] - v[i * P + k]); move[i] = d / P;
    let e = 0; for (let k = i * 320; k < (i + 1) * 320; k++) e += pcm[k] * pcm[k]; loud[i] = Math.log1p(Math.sqrt(e / 320));
  }
  const flat = (x) => { // take away the slow part, keep the syllables
    const m = x.length, y = new Float64Array(m); let sum = 0, sq = 0;
    for (let i = 0; i < m; i++) { let t = 0, k = 0; for (let j = Math.max(0, i - 12); j < Math.min(m, i + 13); j++) { t += x[j]; k++; } y[i] = x[i] - t / k; }
    for (let i = 0; i < m; i++) { sum += y[i]; sq += y[i] * y[i]; } const mean = sum / m, sd = Math.sqrt(sq / m - mean * mean) || 1;
    for (let i = 0; i < m; i++) y[i] = (y[i] - mean) / sd; return y;
  };
  const R = short ? Math.min(2 * F, Math.floor(n / 6)) : 2 * F;
  const lead = (x, y) => { // above zero: the lips move before the sound
    const M = flat(x), A = flat(y), m = M.length; let b = -R, top = -Infinity;
    for (let L = -R; L <= R; L++) { let sum = 0, k = 0; for (let i = Math.max(0, -L); i < Math.min(m, m - L); i++) { sum += M[i] * A[i + L]; k++; } if (sum / k > top) { top = sum / k; b = L; } }
    return b / F;
  };
  const parts = short ? (span >= 24 ? 3 : 2) : Math.max(2, Math.min(5, Math.floor(span / 45))), size = Math.floor(n / parts), leads = [];
  for (let p = 0; p < parts; p++) leads.push(lead(move.subarray(p * size, (p + 1) * size), loud.subarray(p * size, (p + 1) * size)));
  // Most stretches must tell the same story. One odd stretch (a cut, a turned head) is allowed and left out.
  const sorted = [...leads].sort((x, y) => x - y), mid = sorted[Math.floor(sorted.length / 2)];
  const agree = leads.filter((x) => Math.abs(x - mid) <= 0.2);
  if (agree.length < 2 || agree.length < Math.ceil(leads.length * 0.6)) {
    end(0, {command: 'lipsync', status: 'unsure', stretches: leads.map(r2),
      say: 'the stretches do not agree, so there is no answer: check that the box holds the mouth for the whole time (a still at the start and at the end), pick a stretch where the person talks to the camera, and try again'
        + (short ? '. This take is short, which makes the measure weak: if it stays unsure, leave faceShift at 0, render two seconds around a word with a hard "p" or "b", and look at the lips yourself' : '')});
  }
  const off = Math.abs(mid - 0.12) > 0.28;
  end(off ? 1 : 0, {command: 'lipsync', status: off ? 'look' : 'ok', lips_lead_sound_by_s: r2(mid), stretches: leads.map(r2), measured_from: from, measured_to: to,
    say: (off ? `picture and sound are apart: the lips ${mid > 0 ? 'lead' : 'trail'} the sound by about ${r2(Math.abs(mid))} s. Move the camera picture ${mid > 0 ? 'later' : 'earlier'} by about ${r2(Math.abs(mid - 0.12))} s, render a piece and measure again.`
      : 'lips and sound are together (in this measure the lips lead by 0.1 to 0.3 s even when all is well)') + (short ? '. A short take: a weaker measure than 90 seconds would give' : '')});
}
const pcm = samples(media, c), L = levels(pcm);
if (cmd === 'echo') {
  // A call recorded without headphones holds the other person twice: straight from the computer, and again through the
  // microphone 15 to 60 ms later. A copy at a fixed distance leaves a peak at that distance in the averaged cepstrum.
  // The voice's own pitch moves all the time, so it averages away; the copy does not.
  const N = 4096, half = N / 2, step = 2048, win = new Float64Array(N); for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N);
  const fft = (re, im) => {
    for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
    for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
      for (let i = 0; i < N; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, xr = re[q] * cr - im[q] * ci, xi = re[q] * ci + im[q] * cr; re[q] = re[p] - xr; im[q] = im[p] - xi; re[p] += xr; im[p] += xi; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  };
  const lo = Math.round(0.013 * RATE), hi = Math.round(0.070 * RATE), blocks = [], size = 12 * RATE;
  for (let b = 0; b + size / 2 <= pcm.length; b += size) {
    const sum = new Float64Array(half); let n = 0;
    for (let i = b; i + N <= Math.min(pcm.length, b + size); i += step) {
      if (levelAt(L, i / RATE, (i + N) / RATE) < L.threshold + 6) continue;
      const re = new Float64Array(N), im = new Float64Array(N); for (let k = 0; k < N; k++) re[k] = pcm[i + k] * win[k];
      fft(re, im);
      // only the band a small speaker and a microphone both carry (300 to 5000 Hz) says something about a copy
      const lg = new Float64Array(N), im2 = new Float64Array(N), k0 = Math.round(300 * N / RATE), k1 = Math.round(5000 * N / RATE); let mean = 0;
      for (let k = k0; k < k1; k++) { lg[k] = Math.log(re[k] * re[k] + im[k] * im[k] + 1); mean += lg[k]; } mean /= k1 - k0;
      for (let k = k0; k < k1; k++) { const v = (lg[k] - mean) * (0.5 - 0.5 * Math.cos(2 * Math.PI * (k - k0) / (k1 - k0))); lg[k] = v; lg[N - k] = v; }
      fft(lg, im2); for (let q = 0; q < half; q++) sum[q] += lg[q]; n++;
    }
    if (n < 20) continue;
    let best = -Infinity, at = 0; const rest = [];
    for (let q = lo; q < hi; q++) { const v = sum[q] / n; rest.push(v); if (v > best) { best = v; at = q; } }
    const sd = Math.sqrt(rest.reduce((a, v) => a + v * v, 0) / rest.length) || 1;
    blocks.push({from: Math.round(b / RATE), delay_ms: r2(at / RATE * 1000), strength: r2(best / sd)});
  }
  if (!blocks.length) end(0, {command: 'echo', status: 'unsure', say: 'too little speech to tell: record at least 15 seconds in which the other person talks, and try again'});
  const hit = blocks.filter((x) => x.strength >= 9), share = hit.length / blocks.length;
  end(hit.length ? 1 : 0, {command: 'echo', status: hit.length ? 'look' : 'ok', stretches: blocks.length, doubled: hit.length, share: r2(share), found: hit.slice(0, 12),
    say: hit.length ? `the same voice is in the recording twice, about ${hit[0].delay_ms} ms apart, in ${hit.length} of ${blocks.length} stretches: the microphone hears the speakers. Before a real call: headphones, then a new test. In a recording that exists already, the two copies cannot be taken apart: transcripts of the other person will be poor, so read them against the sound before using a quote.`
      : 'no second copy of the voice found'});
}
if (cmd === 'cuts') {
  let keep;
  if (o['keep-frames']) { const fps = Number(o.fps ?? 30); keep = String(o['keep-frames']).split(',').map((r) => r.split('-').map((x) => Number(x) / fps)); }
  else if (o.keep) keep = String(o.keep).split(',').map((r) => r.split('-').map(Number));
  else fail('give the kept ranges: --keep "3.40-5.40,5.83-6.70" (seconds) or --keep-frames "102-162,175-201" --fps 30', 2);
  const calm = quiet(L, 0.06); let found = [];
  const nextCalm = (t) => calm.find(([a, b]) => b > t && a >= t - 0.02), prevCalm = (t) => [...calm].reverse().find(([a, b]) => a < t && b <= t + 0.02);
  const gaps = [];
  keep.forEach(([a, b], i) => {
    if (levelAt(L, b - 0.06, b) >= L.threshold) {
      const q = nextCalm(b);
      if (!(q && q[0] - b <= 0.06)) { // a quiet point within 60 ms is close enough
        if (q) gaps.push(q[0] - b);
        found.push({range: i + 1, at: r2(b), problem: 'ends inside sound: the last word may be clipped', try: q ? `end at ${r2(q[0] + 0.03)} (the next quiet point, ${r2(q[0] - b)} s later)` : 'no quiet point after it: check by ear'});
      }
    }
    if (a > 0.05 && levelAt(L, a, a + 0.04) >= L.threshold && levelAt(L, a - 0.08, a - 0.01) >= L.threshold) {
      const q = prevCalm(a);
      if (!(q && a - q[1] <= 0.06)) found.push({range: i + 1, at: r2(a), problem: 'starts inside sound: the end of the word before may be heard', try: q ? `start at ${r2(q[1] - 0.03)} (the quiet point before)` : 'no quiet point before it: check by ear'});
    }
  });
  // Keyboard noise, breath and the room ring on after a word, and all of them look like sound. With the words heard on
  // this file as a second opinion, a cut is a problem only when it lands inside a heard word.
  let filtered = 0;
  if (o.words) {
    const ws = JSON.parse(fs.readFileSync(String(o.words), 'utf8')).words ?? [];
    const inWord = (t) => ws.find((w) => t > w.s + 0.03 && t < (w.e ?? w.s + 0.3) - 0.03);
    const before = found.length;
    found = found.filter((f) => { const w = inWord(f.at); if (w) f.word = w.w; return !!w; });
    filtered = before - found.length;
  }
  // The signature of a clock mistake: most cuts end the same short distance before a quiet point.
  gaps.sort((x, y) => x - y);
  const mid = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
  const early = gaps.length >= Math.max(2, keep.length * 0.6) && mid >= 0.08 && mid <= 0.45;
  end(found.length ? 1 : 0, {command: 'cuts', status: found.length ? 'look' : 'ok', clock_offset: c.offset, ranges: keep.length, problems: found,
    ...(o.words ? {not_in_a_word: filtered} : {hint: 'add --words <words.json of this file>: then only cuts inside a heard word are reported, without the false alarms'}),
    say: early ? `most cuts end about ${r2(mid)} s before a quiet point: the cut times are probably early by that much. Were they measured on sound without the clock offset (${c.offset} s)?`
      : found.length ? 'look at each one: move the cut to the quiet point, or keep it where the speaker runs two words together and you cut there on purpose'
      : 'every cut lands in a quiet point'});
}
if (cmd === 'removed') {
  // What each cut takes out, word by word, read from the raw take. A retake's words come back a moment later in the
  // kept part; a word that goes and never comes back was probably lost by the cut ("whenever you create something"
  // became "whenever you create", and nothing caught it).
  let keep;
  if (o['keep-frames']) { const fps = Number(o.fps ?? 30); keep = String(o['keep-frames']).split(',').map((r) => r.split('-').map((x) => Number(x) / fps)); }
  else if (o.keep) keep = String(o.keep).split(',').map((r) => r.split('-').map(Number));
  else fail('give the kept ranges: --keep "3.40-5.40,5.83-6.70" (seconds of the raw take) or --keep-frames ... --fps 30', 2);
  keep.sort((a, b) => a[0] - b[0]);
  let ws;
  if (o.words) ws = JSON.parse(fs.readFileSync(String(o.words), 'utf8')).words;
  else { const dir = path.resolve(String(o.dir), 'removed'); ws = transcribe(pieces(pcm, L, dir), dir).words.map((w) => ({w: w.w, s: w.s, e: w.e})); }
  const filler = new Set(['um', 'uh', 'erm', 'er', 'ah', 'hmm', 'mm', 'like', 'so', 'and', 'okay', 'ok', 'alright', 'right', 'well', 'you', 'know', 'i', 'mean', 'the', 'a']);
  const kept = (w) => keep.some(([a, b]) => (w.s + (w.e ?? w.s)) / 2 >= a && (w.s + (w.e ?? w.s)) / 2 <= b);
  const gaps = []; let prev = 0;
  for (const [a, b] of keep) { if (a - prev > 0.05) gaps.push([prev, a]); prev = b; }
  const out = [];
  for (const [a, b] of gaps) {
    const gone = ws.filter((w) => !kept(w) && (w.s + (w.e ?? w.s)) / 2 >= a && (w.s + (w.e ?? w.s)) / 2 <= b);
    if (!gone.length) continue;
    const after = ws.filter((w) => kept(w) && w.s >= b && w.s <= b + 12).map((w) => norm(w.w));
    const lost = gone.filter((w) => !filler.has(norm(w.w)) && !after.includes(norm(w.w)));
    const i0 = ws.indexOf(gone[0]), i1 = ws.indexOf(gone[gone.length - 1]);
    out.push({cut: `${r2(a)}-${r2(b)}`, removes: gone.map((w) => w.w).join(' '), ...(lost.length ? {not_said_again: lost.map((w) => w.w).join(' ')} : {}),
      reads_as: [...ws.slice(Math.max(0, i0 - 5), i0).filter(kept), {w: '//'}, ...ws.slice(i1 + 1, i1 + 6).filter(kept)].map((w) => w.w).join(' ')});
  }
  const bad = out.filter((x) => x.not_said_again);
  end(bad.length ? 1 : 0, {command: 'removed', status: bad.length ? 'look' : 'ok', cuts: gaps.length, with_words: out.length, lost_words: bad.length, removed: out,
    say: bad.length ? 'read each cut with not_said_again: those words leave the video and do not come back after it. A retake is fine; a word the sentence needs is not. "reads_as" is the sentence as the viewer will hear it.' : 'every word a cut takes out comes back right after it (retakes) or is a filler'});
}
if (cmd === 'words' || cmd === 'check' || cmd === 'repeats') {
  const dir = path.resolve(String(o.dir), cmd);
  const heard = transcribe(pieces(pcm, L, dir), dir);
  // Whisper often starts a word inside the pause before it. Where a word "starts" in quiet, move its start to where the sound begins.
  const snap = (w) => { let s = w.s; while (s < w.e - 0.06 && levelAt(L, s, s + 0.04) < L.threshold) s += 0.02; return s; };
  const words = heard.words.map((w) => ({w: w.w, s: r2(snap(w)), e: r2(w.e), p: r2(w.p)}));
  if (cmd === 'check') {
    // With music under the voice the transcriber sometimes skips a whole stretch. Listen to each skipped stretch once more, alone.
    const gaps = [];
    for (let i = 0; i <= words.length; i++) {
      const a = i ? words[i - 1].e + 0.1 : 0, b = i < words.length ? words[i].s - 0.1 : pcm.length / RATE; if (b - a < 1.2) continue;
      let loud = 0; for (let k = Math.floor(a * RATE / HOP); k < Math.min(L.db.length, Math.ceil(b * RATE / HOP)); k++) if (L.db[k] > L.speech - 9) loud++;
      if (loud * HOP / RATE >= 0.8) gaps.push([a, b]);
    }
    if (gaps.length) {
      const again = transcribe(gaps.map(([a, b], i) => { const file = path.join(dir, `gap-${i}.wav`); wav(file, pcm.subarray(Math.round(a * RATE), Math.round(b * RATE))); return {file, start: r2(a), end: r2(b)}; }), dir);
      for (const w of again.words) if (w.p > 0.4) words.push({w: w.w, s: r2(snap(w)), e: r2(w.e), p: r2(w.p)});
      words.sort((x, y) => x.s - y.s);
    }
  }
  if (cmd === 'repeats') {
    // A retake left in the cut sounds like an echo: the same word, or the same few words, twice. Find them by reading.
    const W = words.map((w) => ({k: norm(w.w), w: w.w, s: w.s})).filter((w) => w.k), found = [];
    const at = (x) => { const d = Math.round(x * 10); return `${Math.floor(d / 600)}:${String(Math.floor((d % 600) / 10)).padStart(2, '0')}.${d % 10}`; };
    const around = (s) => { const i = words.findIndex((w) => w.s >= s - 0.01); return words.slice(Math.max(0, i - 6), i + 8).map((w) => w.w).join(' '); };
    const fine = new Set(['very', 'really', 'so', 'no', 'yes', 'yeah', 'bye', 'ha', 'that', 'had', 'many', 'much', 'more', 'long', 'again', 'far', 'on', 'well', 'okay', 'ok', 'now', 'wait', 'go']);
    for (let i = 0; i < W.length; i++) { // the longest run said twice, back to back
      let hit = 0;
      for (let n = 6; n >= 1 && !hit; n--) {
        if (i + 2 * n > W.length) continue;
        let same = true; for (let k = 0; k < n; k++) if (W[i + k].k !== W[i + n + k].k) { same = false; break; }
        if (same && !(n === 1 && (fine.has(W[i].k) || W[i].k.length < 4))) hit = n;
      }
      if (hit) { found.push({at: at(W[i].s), again_at: at(W[i + hit].s), second: W[i + hit].s, words: W.slice(i, i + hit).map((x) => x.w).join(' '), how: 'twice in a row', sentence: around(W[i].s)}); i += 2 * hit - 1; }
    }
    for (let i = 0; i < W.length - 4; i++) for (let j = i + 4; j < W.length - 3 && W[j].s - W[i].s < 12; j++) { // the same start of a sentence, a few seconds apart
      let n = 0; while (j + n < W.length && i + n < j && W[i + n].k === W[j + n].k) n++;
      if (n >= 4 && !found.some((f) => Math.abs(f.second - W[j].s) < 2)) { found.push({at: at(W[i].s), again_at: at(W[j].s), second: W[j].s, words: W.slice(i, i + n).map((x) => x.w).join(' '), how: `again ${r2(W[j].s - W[i].s)} s later`, sentence: around(W[i].s)}); i += n; break; }
    }
    found.sort((x, y) => x.second - y.second); found.forEach((f) => delete f.second);
    // The transcriber writes a stumble as one clean sentence, so a retake often never reaches the list above. It shows
    // as a gap between two heard words with speech-level sound inside it. Transcribe each such gap alone to read it.
    const hidden = [];
    for (let i = 0; i + 1 < words.length; i++) {
      const a = words[i].e + 0.12, b = words[i + 1].s - 0.05; if (b - a < 0.45) continue;
      let loud = 0; for (let k = Math.floor(a * RATE / HOP); k < Math.min(L.db.length, Math.ceil(b * RATE / HOP)); k++) if (L.db[k] > L.speech - 9) loud++;
      const secs = loud * HOP / RATE;
      if (secs >= 0.3) hidden.push({at: at(a), gap_s: r2(b - a + 0.17), speech_s: r2(secs), between: `${words[i].w} … ${words[i + 1].w}`, sentence: around(words[i].s), cut_out: `${r2(a)}-${r2(b)}`});
    }
    end(found.length || hidden.length ? 1 : 0, {command: 'repeats', status: found.length || hidden.length ? 'look' : 'ok', words: W.length, repeats: found, hidden,
      say: (found.length ? 'these words are said twice. Each one is a retake that was left in (cut the first try, keep the second), unless it is a kept mistake you put there on purpose or the person really talks that way. Read the sentence around each and decide. ' : 'nothing is said twice in a row. ')
        + (hidden.length ? 'Under "hidden": speech the transcriber did not write down. Cut each stretch out with ffmpeg (-ss and -to from cut_out, a little silence around it) and run  sound.mjs words  on it alone: a retake, a mumble or a false start hides there.' : '')});
  }
  if (cmd === 'words') {
    const unsure = words.map((w, i) => ({...w, i})).filter((w) => w.p < 0.5 && norm(w.w).length > 1)
      .map((w) => ({word: w.w, at: w.s, sure: w.p, around: words.slice(Math.max(0, w.i - 3), w.i + 4).map((x) => x.w).join(' ')}));
    const result = {clock: c, text: words.map((w) => w.w).join(' '), words, unsure, pauses: quiet(L, 0.4)};
    const file = path.resolve(String(o.out ?? path.join(dir, 'words.json'))); fs.writeFileSync(file, JSON.stringify(result, null, 1));
    end(0, {command: 'words', status: unsure.length ? 'look' : 'ok', file, words: words.length, clock_offset: c.offset, text: result.text, unsure, say: unsure.length ? 'ask the user about the unsure words, as a menu, before cutting' : 'no unsure words'});
  }
  if (!o.captions) fail('give the captions: --captions captions.json  ([{"t":"three","s":1.23}, ...])', 2);
  const caps = JSON.parse(fs.readFileSync(String(o.captions), 'utf8')).flatMap((x) => String(x.t).split(/\s+/).filter(Boolean).map((t) => ({t, s: Number(x.s)})));
  const pairs = [], unheard = [];
  for (const cap of caps) {
    const k = norm(cap.t); if (!k) continue;
    const m = words.filter((w) => norm(w.w) === k && Math.abs(w.s - cap.s) <= 1).sort((x, y) => Math.abs(x.s - cap.s) - Math.abs(y.s - cap.s))[0];
    if (!m) unheard.push({caption: cap.t, at: r2(cap.s)}); else pairs.push({cap, heard: m.s, d: cap.s - m.s});
  }
  // Single words can be off by Whisper's own error. The middle value over all words cannot: that is the real shift.
  const ds = pairs.map((x) => x.d).sort((x, y) => x - y);
  const shift = ds.length ? ds[Math.floor(ds.length / 2)] : 0;
  const stray = pairs.filter((x) => Math.abs(x.d - shift) > 0.25).map((x) => ({caption: x.cap.t, shown: r2(x.cap.s), heard: x.heard, caption_is: x.d < 0 ? `${r2(-x.d)} s early` : `${r2(x.d)} s late`}));
  const dur = pcm.length / RATE, notes = [];
  if (levelAt(L, 0, 0.04) >= L.threshold) notes.push('the video starts inside sound: compare first_words with the script, the first word may be clipped');
  if (levelAt(L, dur - 0.08, dur) >= L.threshold) notes.push('the video ends inside sound: the last word may be clipped');
  const shifted = Math.abs(shift) > 0.07, many = stray.length > Math.max(3, pairs.length * 0.15);
  end(shifted || many ? 1 : 0, {command: 'check', status: shifted || many ? 'look' : 'ok', heard: words.map((w) => w.w).join(' '), first_words: words.slice(0, 5).map((w) => w.w).join(' '), last_words: words.slice(-5).map((w) => w.w).join(' '),
    captions: caps.length, matched: pairs.length, shift_s: r2(shift), stray, not_heard: unheard, notes,
    say: shifted ? `the captions as a whole sit ${r2(Math.abs(shift))} s ${shift < 0 ? 'early' : 'late'}: a clock mistake. Fix the times, render again, check again`
      : many ? 'many single captions are off their word: look at the ones listed'
      : 'the captions sit on their words' + (stray.length ? '; the few listed are worth a look (Whisper is unsure around pauses)' : '') + (unheard.length ? '; captions under not_heard were heard as another word: read "heard" against the script' : '')});
}
fail(`unknown command: ${cmd}`, 2);
