// Creator Video Kit: hide what is private, only that, and let the user decide before the render.
//
//   node kit/private.mjs look  <screen recording> --out checks/private     stills to read, at every change of the screen
//   node kit/private.mjs ask   <screen recording> --hide checks/hide.json --out checks/hide.jpg
//                                                          one row per find: as it is, and as it would look when hidden
//   node kit/private.mjs check <finished video>   --hide checks/hide.json --out checks/hidden.jpg
//                                                          the finished video at the start, middle and end of each one
//
// You (Claude) read the stills from `look` and write hide.json. Look for: names, emails and phone numbers of other people,
// customers and what they pay, revenue, private chats and notifications, passwords, keys and tokens, titles of other tabs,
// products and names that are not public yet. Leave alone what is meant to be seen: a blur over everything tells nothing.
//   [{"what": "customer email", "from": 12.4, "to": 31.0, "box": {"x": 0.12, "y": 0.4, "w": 0.2, "h": 0.03},
//     "choice": "blur" | "show" | "cut",              the user's decision
//     "video_from": 10.1, "video_to": 28.7}]          where it is in the finished video, for `check`
// Times in seconds of the recording, boxes as shares of its picture. When the page scrolls, add "keys":
// [{"at": 14.0, "y": 0.31}, {"at": 15.2, "y": 0.22}] and the box follows. The Stage takes the same list as `hide`.
import fs from 'node:fs';
import path from 'node:path';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('private');
const o = args({}), [cmd, media] = o._;
if (!['look', 'ask', 'check'].includes(cmd) || !media || !fs.existsSync(media) || !o.out) fail('usage: node kit/private.mjs look|ask|check <video> [--hide checks/hide.json] --out <file or folder>', 2);
const info = probe(media), v = info.streams.find((s) => s.codec_type === 'video'), total = Number(info.format.duration), r2 = (x) => Number(x.toFixed(2));
if (!v) fail('this file has no picture', 2);
const still = (t, file, vf) => run('ffmpeg', ['-v', 'error', '-y', '-ss', String(Math.max(0, Math.min(total - 0.05, t))), '-i', media, '-frames:v', '1', '-vf', vf, '-q:v', '3', file]);
const stack = (files, out, columns) => { // same-size pictures on one sheet
  const inputs = files.flatMap((f) => ['-i', f]), rows = Math.ceil(files.length / columns), W = `w0`, H = `h0`;
  if (files.length === 1) { fs.copyFileSync(files[0], out); return; }
  const layout = files.map((_, i) => `${Array(i % columns).fill(W).join('+') || 0}_${Array(Math.floor(i / columns)).fill(H).join('+') || 0}`).join('|');
  run('ffmpeg', ['-v', 'error', '-y', ...inputs, '-filter_complex', files.map((_, i) => `[${i}:v]setsar=1[a${i}]`).join(';') + ';' + files.map((_, i) => `[a${i}]`).join('') + `xstack=inputs=${files.length}:layout=${layout}:fill=black`, '-frames:v', '1', '-q:v', '3', out]);
};

if (cmd === 'look') {
  // twice a second, small and grey: a new still whenever enough of the picture differs from the last one taken, so a slow
  // scroll or a line of text that appears is seen too; and one every 20 seconds whatever happens
  const w = 320, h = 180, raw = run('ffmpeg', ['-v', 'error', '-i', media, '-an', '-vf', `fps=2,scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], {encoding: 'buffer'}).stdout, n = Math.floor(raw.length / (w * h)), times = [];
  let last = -1; const part = Number(o.change ?? 0.0015) * w * h;
  for (let i = 0; i < n; i++) {
    let d = 0; if (last >= 0) for (let k = 0; k < w * h; k++) if (Math.abs(raw[i * w * h + k] - raw[last * w * h + k]) > 24) d++;
    if (last < 0 || d > part && i - last >= 2 || i - last >= 40) { times.push(i / 2 + 0.05); last = i; }
  }
  fs.mkdirSync(o.out, {recursive: true}); const max = Number(o.max ?? 60), step = Math.max(1, times.length / max), pick = times.filter((_, i) => Math.floor(i / step) !== Math.floor((i - 1) / step));
  const files = pick.map((t, i) => { const f = path.join(String(o.out), `${String(i + 1).padStart(2, '0')}-${r2(t)}s.jpg`); still(t, f, `scale='min(1800,iw)':-2`); return f; });
  done('PRIVATE', {command: 'look', status: 'ok', stills: files, skipped: times.length - pick.length, say: 'open and read every still: small text matters here. Something that is on screen between two stills can be missed, so say what you looked at and ask the user what else was open. Listen too: a private name can be said aloud or sit in a caption.'});
} else {
  if (!o.hide || !fs.existsSync(String(o.hide))) fail('give the list: --hide checks/hide.json', 2);
  const all = JSON.parse(fs.readFileSync(String(o.hide), 'utf8')); if (!Array.isArray(all) || !all.length) fail('hide.json holds nothing', 2);
  const out = path.resolve(String(o.out)), tmp = path.join(path.dirname(out), '.private'); fs.mkdirSync(tmp, {recursive: true}); const files = [];
  const boxAt = (h, t) => { let b = {...h.box}; const ks = h.keys ?? []; ks.forEach((k, i) => { const p = i ? {...h.box, ...ks[i - 1]} : h.box, q = {...h.box, ...k}, a = i ? ks[i - 1].at : h.from; if (t >= a) { const e = Math.min(1, (t - a) / Math.max(0.01, k.at - a)); b = {x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e, w: p.w + (q.w - p.w) * e, h: p.h + (q.h - p.h) * e}; } }); return b; };
  if (cmd === 'ask') {
    all.forEach((h, i) => {
      const t = (h.from + h.to) / 2, b = boxAt(h, t), X = Math.round(b.x * v.width), Y = Math.round(b.y * v.height), W = Math.max(8, Math.round(b.w * v.width)), H = Math.max(8, Math.round(b.h * v.height)), rad = Math.max(1, Math.min(Math.floor(Math.min(W, H) / 4) - 1, Math.round(v.height / 60)));
      const a = path.join(tmp, `${i}a.jpg`), c = path.join(tmp, `${i}b.jpg`), size = 'scale=960:-2';
      still(t, a, `drawbox=x=${X}:y=${Y}:w=${W}:h=${H}:color=red:t=${Math.max(3, Math.round(v.height / 270))},${size}`);
      run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', media, '-frames:v', '1', '-filter_complex', `[0:v]split[m][n];[n]crop=${W}:${H}:${X}:${Y},boxblur=luma_radius=${rad}:luma_power=4:chroma_radius=${Math.max(1, Math.floor(rad / 2))}:chroma_power=4[b];[m][b]overlay=${X}:${Y},${size}`, '-q:v', '3', c]);
      files.push(a, c);
    });
    stack(files, out, 2);
    done('PRIVATE', {command: 'ask', status: 'ok', sheet: out, rows: all.map((h, i) => ({row: i + 1, what: h.what, seconds: `${h.from}-${h.to}`})), undecided: all.filter((h) => !h.choice).length, say: 'show the sheet before the render: left is the recording, right is with it hidden. One menu: "Blur all (Recommended) / Let me pick / Leave as it is". For picks, each one is Blur, Show or Cut. Write the answers into hide.json.'});
  } else {
    const list = all.filter((h) => (h.choice ?? 'blur') === 'blur'), missing = list.filter((h) => h.video_from === undefined || h.video_to === undefined);
    if (missing.length) fail('add "video_from" and "video_to" (seconds in the finished video) for: ' + missing.map((h) => h.what).join(', '), 2);
    list.forEach((h, i) => [h.video_from + 0.05, (h.video_from + h.video_to) / 2, h.video_to - 0.1].forEach((t, k) => { const f = path.join(tmp, `${i}-${k}.jpg`); still(t, f, 'scale=900:-2'); files.push(f); }));
    if (!files.length) fail('nothing on the list is to be blurred', 2);
    stack(files, out, 3);
    done('PRIVATE', {command: 'check', status: 'look', sheet: out, rows: list.map((h, i) => ({row: i + 1, what: h.what})), say: 'look at every still yourself: the start, the middle and the end of each hidden thing. Can any of it be read? Did the page move out from under a blur? Nothing goes out before the answer is no.'});
  }
  fs.rmSync(tmp, {recursive: true, force: true});
}
