// Creator Video Kit: watch a picture the way a viewer would, in numbers.
//
//   node kit/watch.mjs screen <screen-only video> [--voice <file with the voice>] [--out plan.json] [--hold 6]
//        Where the screen is still and where it changes, where the content sits inside the frame, and which
//        layout every stretch wants: the face full screen, the screen beside the face, or the screen alone. It also
//        finds typing (small changes in one small box), the moments the viewer most needs the screen.
//   node kit/watch.mjs faces  <camera-only video> [--at "64-90,300-312"] [--every 3] [--out checks/faces.jpg]
//        Stills of the face on one sheet, for you to look at: which moments deserve more of the frame.
//   node kit/watch.mjs video  <finished video>
//        How much of the running time shows a picture in which almost nothing moves. A viewer leaves there.
//
// A still screen under a talking voice is the most common way a screen video loses people: the voice carries on,
// the picture gives the eye nothing. `screen` finds those stretches before the edit; `video` proves they are gone.
import fs from 'node:fs';
import {args, done, fail, guard, probe, run} from './lib.mjs';

guard('watch');
const end = (code, data) => { done('WATCH', data); process.exit(code); };
const o = args({hold: 6});
const [cmd, media] = o._;
if (!cmd || !media) fail('usage: node kit/watch.mjs screen|faces|video <file> [options]', 2);
if (!fs.existsSync(media)) fail(`file not found: ${media}`, 2);

const W = 160, H = 90, P = W * H, FPS = 2;
const r2 = (x) => Math.round(x * 100) / 100, clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const info = probe(media), seconds = Number(info.format.duration);
if (!info.streams.some((s) => s.codec_type === 'video')) fail('this file has no picture', 2);

if (cmd === 'faces') {
  // Numbers cannot read a face. This puts stills of the camera picture on one sheet so YOU can: look for the stare
  // into the lens, the grin, the raised eyebrow, and give those moments more room (layout "half", or a zoom).
  const os = await import('node:os'), path = await import('node:path');
  const spans = o.at ? String(o.at).split(',').map((x) => x.split('-').map(Number)) : [[0, seconds]];
  const span = spans.reduce((n, [x, y]) => n + (y - x), 0), every = Math.max(Number(o.every ?? 3), span / 48);
  const times = []; for (const [x, y] of spans) for (let t = x + every / 2; t < y; t += every) times.push(Number(t.toFixed(2)));
  if (!times.length) fail('no moments to show: check --at "from-to,from-to" (seconds)', 2);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-faces-')), cols = Math.min(8, times.length), rows = Math.ceil(times.length / cols);
  times.forEach((t, i) => run('ffmpeg', ['-v', 'error', '-y', '-ss', String(t), '-i', media, '-frames:v', '1', '-vf', 'scale=320:-2', '-q:v', '4', path.join(dir, `f-${String(i).padStart(3, '0')}.jpg`)]));
  const out = path.resolve(String(o.out ?? 'faces.jpg')); fs.mkdirSync(path.dirname(out), {recursive: true});
  run('ffmpeg', ['-v', 'error', '-y', '-framerate', '1', '-i', path.join(dir, 'f-%03d.jpg'), '-vf', `tile=${cols}x${rows}:padding=6:margin=6:color=0x111318`, '-frames:v', '1', '-q:v', '3', out]);
  fs.rmSync(dir, {recursive: true, force: true});
  end(0, {command: 'faces', status: 'ok', file: out, columns: cols, stills: times.length, seconds_apart: r2(every), times: times.map((t) => clock(t)).join(' '),
    say: `Look at the sheet. The stills run left to right, top to bottom, ${cols} to a row, at the times listed. Note the moments where the face is worth more room and give them layout "half" or a zoom in the parts.`});
}

const b = run('ffmpeg', ['-v', 'error', '-i', media, '-an', '-vf', `fps=${FPS},scale=${W}:${H}:flags=area,format=gray`, '-f', 'rawvideo', '-'], {encoding: 'buffer'}).stdout;
const n = Math.floor(b.length / P);
if (n < FPS * 4) fail('the video is too short to judge', 2);
// moved[i]: the share of the picture that changed between sample i-1 and sample i
const moved = new Float64Array(n);
for (let i = 1; i < n; i++) { let c = 0; const p = (i - 1) * P, q = i * P; for (let k = 0; k < P; k++) if (Math.abs(b[q + k] - b[p + k]) > 14) c++; moved[i] = c / P; }
moved[0] = moved[1];
const runs = (flag, minSeconds) => { // stretches where flag holds for at least minSeconds
  const out = []; let s = -1;
  for (let i = 0; i <= n; i++) { const f = i < n && flag(i); if (f && s < 0) s = i; if (!f && s >= 0) { if ((i - s) / FPS >= minSeconds) out.push([s / FPS, i / FPS]); s = -1; } }
  return out;
};

if (cmd === 'video') {
  // The middle value of ten seconds of change, so one caption or one blink does not count as movement.
  const mid = new Float64Array(n), w = 5 * FPS;
  for (let i = 0; i < n; i++) { const part = Array.from(moved.subarray(Math.max(0, i - w), Math.min(n, i + w + 1))).sort((x, y) => x - y); mid[i] = part[Math.floor(part.length / 2)]; }
  const quiet = runs((i) => mid[i] < 0.02, 10), total = quiet.reduce((s, [x, y]) => s + y - x, 0), share = total / seconds;
  const longest = [...quiet].sort((x, y) => (y[1] - y[0]) - (x[1] - x[0])).slice(0, 6).map(([x, y]) => ({from: clock(x), to: clock(y), seconds: Math.round(y - x)}));
  const worst = longest[0]?.seconds ?? 0, look = share > 0.15 || worst > 25;
  end(look ? 1 : 0, {command: 'video', status: look ? 'look' : 'ok', still_share: r2(share), still_seconds: Math.round(total), stretches: quiet.length, longest,
    say: look ? `for ${Math.round(share * 100)}% of the running time almost nothing moves in the picture (the longest stretch is ${worst} s). Look at a still from each stretch listed: where the person is talking, show the face or put a graphic there; where they are waiting, cut or speed up.`
      : 'the picture keeps moving: no long still stretches'});
}

if (cmd === 'screen') {
  const hold = Number(o.hold);
  // 1. Is the screen changing? Typing, scrolling and new answers change it; a pointer wandering does not count.
  const busyNow = (i) => moved[i] > 0.0015, busy = new Uint8Array(n);
  for (let i = 0; i < n; i++) for (let j = Math.max(0, i - FPS); j <= Math.min(n - 1, i + FPS); j++) if (busyNow(j)) { busy[i] = 1; break; }
  // 2. Is somebody talking? One flag per picture sample, from the loudness of the voice.
  const voiceFile = o.voice ? String(o.voice) : media, talk = new Uint8Array(n);
  const hasSound = probe(voiceFile).streams.some((s) => s.codec_type === 'audio');
  if (hasSound) {
    const a = run('ffmpeg', ['-v', 'error', '-i', voiceFile, '-vn', '-ac', '1', '-ar', '8000', '-f', 's16le', '-'], {encoding: 'buffer'}).stdout;
    const pcm = new Int16Array(a.buffer, a.byteOffset, Math.floor(a.length / 2)), step = 8000 / FPS, m = Math.min(n, Math.floor(pcm.length / step)), db = new Float64Array(m);
    for (let i = 0; i < m; i++) { let e = 0; for (let k = i * step; k < (i + 1) * step; k++) e += pcm[k] * pcm[k]; db[i] = 10 * Math.log10(e / step + 1); }
    const sorted = Array.from(db).sort((x, y) => x - y), floor = sorted[Math.floor(m * 0.1)], top = sorted[Math.floor(m * 0.9)], line = floor + Math.max(6, 0.3 * (top - floor));
    for (let i = 0; i < m; i++) if (db[i] > line) talk[i] = 1;
    let gap = -1; // a breath of up to 1.5 s is still talking
    for (let i = 0; i < m; i++) { if (talk[i]) { if (gap >= 0 && i - gap <= 1.5 * FPS) for (let j = gap; j < i; j++) talk[j] = 1; gap = -1; } else if (gap < 0 && i > 0 && talk[i - 1]) gap = i; }
  }
  // 2b. Is somebody typing? Typing changes a few pixels in one small box, too few for step 1 to see at this size, and
  //     the person often reads the words aloud as they type, so it looked like "talking over a still screen". It is
  //     the moment the viewer most needs the screen. A finer look finds it: small changes, all inside one small box.
  const TW = 320, TH = 180, TP = TW * TH;
  const tb = run('ffmpeg', ['-v', 'error', '-i', media, '-an', '-vf', `fps=${FPS},scale=${TW}:${TH}:flags=area,format=gray`, '-f', 'rawvideo', '-'], {encoding: 'buffer'}).stdout;
  const tn = Math.min(n, Math.floor(tb.length / TP)), typing = new Uint8Array(n), tbox = [];
  for (let i = 1; i < tn; i++) {
    let c = 0, x0 = TW, y0 = TH, x1 = -1, y1 = -1; const p = (i - 1) * TP, q = i * TP;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) { const k = y * TW + x; if (Math.abs(tb[q + k] - tb[p + k]) > 20) { c++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
    if (c >= 6 && c < TP * 0.02 && x1 - x0 < TW * 0.6 && y1 - y0 < TH * 0.22) { typing[i] = 1; tbox[i] = [x0 / TW, y0 / TH, (x1 + 1) / TW, (y1 + 1) / TH]; }
  }
  const typed = []; // stretches of 2 s and more in which most samples show typing (a pause between words is allowed)
  { let s = -1, last = -1; for (let i = 0; i <= n; i++) { const on = i < n && typing[i]; if (on) { if (s < 0) s = i; last = i; } else if (s >= 0 && (i - last > 3 * FPS || i === n)) { if ((last + 1 - s) / FPS >= 2) typed.push([s, last + 1]); s = -1; } } }
  const typeAt = (i) => typed.some(([a, z]) => i >= a && i < z);
  for (let i = 0; i < n; i++) if (typeAt(i)) busy[i] = 1;
  // 3. Stretches. A still stretch counts only when it lasts: shorter ones belong to the action around them.
  const still = new Uint8Array(n); for (const [x, y] of runs((i) => !busy[i], hold)) for (let i = Math.round(x * FPS); i < Math.round(y * FPS); i++) still[i] = 1;
  const kind = (i) => still[i] ? (talk[i] ? 'face' : 'wait') : (talk[i] ? 'split' : 'screen');
  let parts = []; for (let i = 0; i < n; i++) { const k = kind(i), last = parts[parts.length - 1]; if (last && last.layout === k) last.to = (i + 1) / FPS; else parts.push({from: i / FPS, to: (i + 1) / FPS, layout: k}); }
  // a stretch under 3 s joins the one before it, so the layout never flickers
  const merged = []; for (const p of parts) { const last = merged[merged.length - 1]; if (last && (p.to - p.from < 3 || last.layout === p.layout)) last.to = p.to; else merged.push({...p}); }
  if (merged.length > 1 && merged[0].to - merged[0].from < 3) { merged[1].from = merged[0].from; merged.shift(); }
  const why = {face: 'the person talks and the screen does not change: show the face full screen, or the face with a graphic',
    split: 'the person talks while the screen changes: the screen (cropped to its content) beside the face',
    screen: 'the screen changes and nobody talks: the screen alone; speed it up when it runs long, with music under it',
    wait: 'nothing changes and nobody talks: cut it'};
  const plan = merged.map((p) => ({from: r2(p.from), to: r2(p.to), at: `${clock(p.from)}-${clock(p.to)}`, seconds: Math.round(p.to - p.from), layout: p.layout}));
  // The typing stretches, each with the box the words appear in: a part with `crop` on it is the typing zoom. The box
  // is widened to a readable line; check with a still and Stage's textCrop() that the words will read on a phone.
  const typingOut = typed.map(([a, z]) => {
    let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (let i = a; i < z; i++) if (tbox[i]) { x0 = Math.min(x0, tbox[i][0]); y0 = Math.min(y0, tbox[i][1]); x1 = Math.max(x1, tbox[i][2]); y1 = Math.max(y1, tbox[i][3]); }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, w = Math.min(1, Math.max(0.4, (x1 - x0) * 1.3)), h = Math.min(1, Math.max(w, (y1 - y0) * 2.2)); // at least the 16:9 shape of the screen itself
    const box = {x: r2(Math.max(0, Math.min(1 - w, cx - w / 2))), y: r2(Math.max(0, Math.min(1 - h, cy - h / 2))), w: r2(w), h: r2(h)};
    return {from: r2(a / FPS), to: r2(z / FPS), at: `${clock(a / FPS)}-${clock(z / FPS)}`, crop: box};
  });
  for (const p of plan) { const t = typingOut.find((x) => x.from < p.to && x.to > p.from); if (t && p.layout !== 'wait') { p.typing = true; p.crop = t.crop; } }
  // 4. Where the content sits. Plain edges around a window are wasted picture: the split layout crops to this box.
  let content = null;
  { const edge = []; const f0 = Math.floor(n / 2) * P; for (let x = 0; x < W; x++) edge.push(b[f0 + x], b[f0 + (H - 1) * W + x]); for (let y = 0; y < H; y++) edge.push(b[f0 + y * W], b[f0 + y * W + W - 1]);
    edge.sort((x, y) => x - y); const bg = edge[Math.floor(edge.length / 2)], plain = edge.filter((v) => Math.abs(v - bg) <= 6).length / edge.length;
    if (plain > 0.9) {
      const col = new Float64Array(W), row = new Float64Array(H); let used = 0;
      for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 120))) { used++; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (Math.abs(b[i * P + y * W + x] - bg) > 10) { col[x]++; row[y]++; } }
      const cols = [...col].map((v, x) => v / (used * H) > 0.01 ? x : -1).filter((x) => x >= 0), rows = [...row].map((v, y) => v / (used * W) > 0.01 ? y : -1).filter((y) => y >= 0);
      if (cols.length && rows.length) { const x0 = Math.max(0, cols[0] - 2), x1 = Math.min(W, cols[cols.length - 1] + 3), y0 = Math.max(0, rows[0] - 2), y1 = Math.min(H, rows[rows.length - 1] + 3);
        content = {x: r2(x0 / W), y: r2(y0 / H), w: r2((x1 - x0) / W), h: r2((y1 - y0) / H), empty_share: r2(1 - ((x1 - x0) * (y1 - y0)) / P)}; }
    } }
  // 5. A home for the face bubble. In every "screen" stretch, the corner of the picture where least happens and least
  //    is shown. It keeps the corner it had unless that corner gets busy: a bubble that wanders tires the eye.
  { const box = content ?? {x: 0, y: 0, w: 1, h: 1}, cw = Math.max(8, Math.round(box.w * W * 0.24)), chh = Math.max(6, Math.round(box.h * H * 0.36));
    const x0 = Math.round(box.x * W), y0 = Math.round(box.y * H), x1 = Math.round((box.x + box.w) * W) - cw, y1 = Math.round((box.y + box.h) * H) - chh;
    const corners = {tl: [x0, y0], tr: [x1, y0], bl: [x0, y1], br: [x1, y1]};
    let home = 'br';
    for (const p of plan) {
      if (p.layout !== 'screen' && p.layout !== 'split') continue;
      const i0 = Math.max(1, Math.round(p.from * FPS)), i1 = Math.min(n, Math.round(p.to * FPS)), score = {};
      for (const [name, [cx, cy]] of Object.entries(corners)) {
        let busy = 0, detail = 0, seen = 0;
        for (let i = i0; i < i1; i += Math.max(1, Math.floor((i1 - i0) / 60))) { seen++;
          for (let y = cy; y < cy + chh; y++) for (let x = cx; x < cx + cw - 1; x++) { const q = i * P + y * W + x; if (Math.abs(b[q] - b[q - P]) > 14) busy++; if (Math.abs(b[q] - b[q + 1]) > 10) detail++; } }
        score[name] = (busy * 4 + detail) / Math.max(1, seen * cw * chh);
      }
      const best = Object.keys(score).sort((x, y) => score[x] - score[y])[0];
      if (score[home] > score[best] * 1.6 + 0.01) home = best;
      if (p.layout === 'screen') p.bubble = home;
    } }
  // 6. Moments in which nobody speaks, 1.5 s and longer: the only places a silent shot of the face may be taken from.
  const silent = hasSound ? runs((i) => !talk[i], 1.5).map(([x, y]) => ({from: r2(x), to: r2(y), at: `${clock(x)}-${clock(y)}`})) : [];
  const sum = (k) => Math.round(plan.filter((p) => p.layout === k).reduce((s, p) => s + p.seconds, 0));
  const out = {command: 'screen', status: 'ok', seconds: Math.round(seconds), voice: hasSound ? 'heard' : 'no sound in the file: give the voice with --voice',
    totals: {face: sum('face'), split: sum('split'), screen: sum('screen'), wait: sum('wait')}, content, why, stretches: plan.length, silent_moments: silent.length, typing: typingOut};
  if (o.out) { fs.writeFileSync(String(o.out), JSON.stringify({...out, plan, silent}, null, 1)); out.plan_file = String(o.out); } else out.plan = plan.slice(0, 40);
  out.say = `of ${clock(seconds)}: ${clock(sum('face'))} wants the face (talking over a still screen), ${clock(sum('split'))} wants screen beside face, ${clock(sum('screen'))} is screen alone, ${clock(sum('wait'))} is waiting to cut.` + (content && content.empty_share > 0.25 ? ` ${Math.round(content.empty_share * 100)}% of the screen picture is empty edge: crop to the content box.` : '') + ' Times are on this file\'s own clock. This is a first plan: look at a still from each long stretch before trusting it. Under "typing": where the person types, with the box the words appear in. Those stretches never show the face alone: give them the screen with crop (the typing zoom), or a PromptCard where the words would still be too small on a phone. Each "screen" stretch names a corner for the face bubble (bubble: tl, tr, bl or br): the quiet one, changed only when it gets busy. Then run  watch.mjs faces  on the camera export over the "screen" stretches (the person is silent there, often typing or waiting): a good face in one of them earns layout "half" or a zoom.';
  end(0, out);
}
fail('unknown command: use screen, faces or video', 2);
