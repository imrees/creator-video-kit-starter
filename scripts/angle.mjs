// Creator Video Kit: a second camera, lined up with the first by sound.
//
//   node kit/angle.mjs --main a-face.mp4 --second "IMG_0412.MOV" --out b-face.mp4
//
// OpenScreen records one camera. A second angle (a phone on a stand, the phone's own Camera app, which gives the
// sharpest picture) is recorded on its own and lined up here: both files hear the same room, so the sound tells how
// far apart they started. The new file has the main file's length, frame rate and clock, so the Stage plays it with
// the same cuts and holds: <Stage face="a-face.mp4" faceB="b-face.mp4" faceBSize={{width: 1080, height: 1920}} ...>.
//
// Rules that make it work:
//   - The main file is the camera export of the WHOLE take, with no trims in OpenScreen. Make the cuts in the Stage
//     (`cuts`), so the same cuts land on both angles.
//   - Both cameras must record sound (the phone's own microphone is enough; it is only used to line up).
//   - A phone's HDR picture (HLG or PQ) is converted to normal colour; a phone held upright stays upright (1080x1920):
//     the Stage crops it into the face window.
// The last line starts with KIT_ANGLE: the offset, how sure it is, and the size to give the Stage.
import fs from 'node:fs';
import path from 'node:path';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('angle');
const o = args({});
if (!o.main || !o.second || !o.out) fail('usage: node kit/angle.mjs --main <camera export of the whole take> --second <the other camera file> --out <b-face.mp4>', 2);
for (const f of [o.main, o.second]) if (!fs.existsSync(String(f))) fail(`file not found: ${f}`, 2);
const out = path.resolve(String(o.out));
if (fs.existsSync(out) && !o.overwrite) fail(`${out} exists already. Pick a new name.`, 2);

const A = probe(String(o.main)), B = probe(String(o.second));
const av = A.streams.find((s) => s.codec_type === 'video'), bv = B.streams.find((s) => s.codec_type === 'video');
if (!A.streams.some((s) => s.codec_type === 'audio')) fail('the main file has no sound. Export the camera with its sound, or give the screen export (it carries the microphone) as --main.', 2);
if (!B.streams.some((s) => s.codec_type === 'audio')) fail('the second camera file has no sound, so there is nothing to line it up by. Record it with the camera\'s own microphone on.', 2);
const [fn, fd] = String(av.r_frame_rate).split('/').map(Number), fps = fn / (fd || 1);
const frames = Number(av.nb_frames) || Math.round(Number(A.format.duration) * fps);

// 1. The loudness of each file, 100 times a second.
const RATE = 8000, HOP = 80;
const env = (file) => {
  const b = run('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(RATE), '-f', 's16le', '-'], {encoding: 'buffer'}).stdout;
  const x = new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2)), n = Math.floor(x.length / HOP), e = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * HOP; k < (i + 1) * HOP; k++) s += x[k] * x[k]; e[i] = Math.log1p(Math.sqrt(s / HOP)); }
  return e;
};
const z = (x) => { let m = 0; for (const v of x) m += v; m /= x.length; let q = 0; for (const v of x) q += (v - m) ** 2; const sd = Math.sqrt(q / x.length) || 1; return x.map((v) => (v - m) / sd); };
const down = (x, k) => { const y = new Float64Array(Math.floor(x.length / k)); for (let i = 0; i < y.length; i++) { let s = 0; for (let j = 0; j < k; j++) s += x[i * k + j]; y[i] = s / k; } return y; };
const ea = z(env(String(o.main))), eb = z(env(String(o.second)));
// score of a lag: B's sample i lines up with A's sample i + lag
const score = (a, b, lag) => { let s = 0, n = 0; const i0 = Math.max(0, -lag), i1 = Math.min(b.length, a.length - lag); for (let i = i0; i < i1; i++) { s += a[i + lag] * b[i]; n++; } return n >= Math.max(20, Math.min(a.length, b.length) * 0.3) ? s / n : -Infinity; };
// 2. Coarse (10 a second) over every lag, then fine (100 a second) around the best one.
const ca = z(down(ea, 10)), cb = z(down(eb, 10));
let best = 0, top = -Infinity, second = -Infinity;
const all = [];
for (let lag = -cb.length + 20; lag < ca.length - 20; lag++) { const sc = score(ca, cb, lag); all.push([lag, sc]); if (sc > top) { top = sc; best = lag; } }
for (const [lag, sc] of all) if (Math.abs(lag - best) > 20 && sc > second) second = sc;
let fine = best * 10, ftop = -Infinity;
for (let lag = best * 10 - 30; lag <= best * 10 + 30; lag++) { const sc = score(ea, eb, lag); if (sc > ftop) { ftop = sc; fine = lag; } }
const offset = fine / 100; // seconds: the second camera started this long after the main one (negative: before)
const sure = Number.isFinite(top) && top > 0.3 && (!Number.isFinite(second) || top - second > 0.08);

// 3. The picture: same clock, same length, same frame rate, normal colour.
const transfer = String(run('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer', '-of', 'csv=p=0', String(o.second)]).stdout).trim();
const hdr = /arib-std-b67|smpte2084/.test(transfer);
const filters = String(run('ffmpeg', ['-hide_banner', '-filters'], {allowFail: true}).stdout);
const hasZ = / zscale /.test(filters) && / tonemap /.test(filters);
const vf = [];
if (hdr) vf.push(hasZ ? `zscale=tin=${transfer}:pin=bt2020:min=bt2020nc:t=linear:npl=${transfer === 'smpte2084' ? 100 : 400},format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv`
  : 'colorspace=all=bt709:iall=bt2020:fast=1');
vf.push(`fps=${fps}`, `scale=w='if(gt(iw,ih),-2,1080)':h='if(gt(iw,ih),1080,-2)'`, 'format=yuv420p');
const pre = offset < 0 ? ['-ss', String(-offset)] : [];
if (offset > 0) vf.splice(vf.length - 1, 0, `tpad=start_duration=${offset}:color=black`); // after the colour work: padded frames carry no colour tags
run('ffmpeg', ['-v', 'error', '-y', ...pre, '-i', String(o.second), '-an', '-vf', vf.join(','), '-frames:v', String(frames), '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', out]);
const R = probe(out), rv = R.streams.find((s) => s.codec_type === 'video');
const got = Number(rv.nb_frames);
const short = got < frames;
done('ANGLE', {status: sure && !short ? 'ok' : 'look', file: out, offset_s: Number(offset.toFixed(2)), sure: Number(top.toFixed(2)), next_best: Number(second.toFixed(2)),
  frames: got, main_frames: frames, size: `${rv.width}x${rv.height}`, hdr_converted: hdr ? (hasZ ? 'tone-mapped' : 'approximate (this ffmpeg has no zscale): look at a still') : 'not needed',
  stage: `faceB="${path.basename(out)}" faceBSize={{width: ${rv.width}, height: ${rv.height}}}`,
  say: (!sure ? 'the sound did not line up clearly: look at a still of both angles at a clap or a word and check by eye. ' : `the second camera started ${Math.abs(offset).toFixed(2)} s ${offset >= 0 ? 'after' : 'before'} the main one. `)
    + (short ? `it ends ${((frames - got) / fps).toFixed(1)} s before the main take: give those stretches angle a. ` : '')
    + (offset > 0 ? `its first ${offset.toFixed(1)} s are black: angle a there. ` : '')
    + 'Measure lip sync on it once (sound.mjs lipsync with the main take\'s sound) before trusting it. A change of angle is a cut: put it on a pause or a new thought, and come back to angle a for anything shown on the screen.'});
