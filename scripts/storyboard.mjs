// Creator Video Kit: a storyboard made of real frames, one still per scene, on one sheet.
//
//   node kit/storyboard.mjs --comp Short --scenes scenes.json --out checks/storyboard.jpg
//   node kit/storyboard.mjs --comp Main --frames 30,240,900 --out checks/look.jpg     any frames you want to look at
//   node kit/storyboard.mjs --comp Main --every 20 --out checks/look.jpg             one still every 20 seconds
//
// scenes.json: [{"frame": 12, "title": "Hook", "time": "0:00", "line": "the words spoken or shown here"}, ...]
// The stills are rendered from the video's own code, so the sheet shows what the viewer will get, not a promise.
// The sheet itself is drawn by Remotion too (the same road the stills took), so it works wherever a render works.
// Run it in the project folder. Options: --entry src/index.ts  --cols 4  --heading "text above the sheet"  --props props.json
import fs from 'node:fs';
import path from 'node:path';
import {args, done, ensureBundle, fail, fromProject, guard, loadKitEnv, run} from './lib.mjs';

guard('storyboard');
const o = args({entry: 'src/index.ts', out: 'storyboard.jpg'});
if (!o.comp || !(o.scenes || o.frames || o.every)) fail('usage: node kit/storyboard.mjs --comp <id> --scenes scenes.json | --frames 30,240,900 | --every 20 [--out storyboard.jpg]', 2);
loadKitEnv();
let scenes = o.scenes ? JSON.parse(fs.readFileSync(String(o.scenes), 'utf8')) : String(o.frames ?? '').split(',').filter(Boolean).map((f) => ({frame: Number(f), line: 'frame ' + Number(f)}));
if (!Array.isArray(scenes)) fail('scenes.json holds no scenes', 2);

const work = path.resolve('out', `.pieces-${o.comp}`);
const {serveUrl} = await ensureBundle(String(o.entry), work);
const {renderStill, selectComposition} = await fromProject('@remotion/renderer');
const {bundle} = await fromProject('@remotion/bundler');
const inputProps = o.props ? JSON.parse(fs.readFileSync(String(o.props), 'utf8')) : {};
const composition = await selectComposition({serveUrl, id: String(o.comp), inputProps});
if (o.every) { // one still every so many seconds, at most 48: the quick way to look through a finished build
  const step = Math.max(Number(o.every) * composition.fps, composition.durationInFrames / 48);
  for (let f = Math.round(step / 2); f < composition.durationInFrames; f += step) scenes.push({frame: Math.round(f), line: ''});
}
if (scenes.length === 0) fail('no frames to draw', 2);
const portrait = composition.height > composition.width;
// Balanced rows: up to 6 across for vertical videos, 3 across for 16:9.
const perRow = portrait ? 6 : (scenes.length > 9 ? 4 : 3);
const cols = Number(o.cols ?? Math.ceil(scenes.length / Math.ceil(scenes.length / perRow)));
const thumbW = portrait ? 300 : 520;
const thumbH = Math.round((thumbW * composition.height) / composition.width);
const dir = path.join(work, 'board'), pub = path.join(dir, 'public');
fs.rmSync(dir, {recursive: true, force: true}); fs.mkdirSync(pub, {recursive: true});

const cells = [];
for (let i = 0; i < scenes.length; i++) {
  const s = scenes[i];
  const frame = Math.max(0, Math.min(composition.durationInFrames - 1, Math.round(Number(s.frame))));
  const name = `s-${String(i).padStart(2, '0')}.jpg`;
  await renderStill({composition, serveUrl, inputProps, frame, output: path.join(pub, name), imageFormat: 'jpeg', jpegQuality: 86, scale: (thumbW * 2) / composition.width, logLevel: 'error'});
  const secs = frame / composition.fps;
  cells.push({img: name, n: i + 1, time: String(s.time ?? `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, '0')}`), title: String(s.title ?? ''), line: String(s.line ?? '')});
}
const rows = Math.ceil(scenes.length / cols), pad = 28, gap = 22, textH = 118, headH = o.heading ? 64 : 0;
const W = pad * 2 + cols * thumbW + (cols - 1) * gap;
const H = pad * 2 + headH + rows * (thumbH + textH) + (rows - 1) * gap;
const out = path.resolve(String(o.out));
fs.mkdirSync(path.dirname(out), {recursive: true});
const stills = cells.map((c) => path.join(pub, c.img));

let drawn = false, why = '';
try {
  const D = {W, H, pad, gap, cols, thumbW, thumbH, textH, headH, heading: o.heading ? String(o.heading) : '', cells};
  // A one-frame composition that lays the stills out. Plain JavaScript, so it needs nothing the project lacks.
  fs.writeFileSync(path.join(dir, 'entry.jsx'), `import React from 'react';
import {registerRoot, Composition, AbsoluteFill, Img, staticFile} from 'remotion';
const D = ${JSON.stringify(D)};
const e = React.createElement;
const font = '-apple-system, "Helvetica Neue", Inter, Poppins, Lato, "DejaVu Sans", Arial, sans-serif';
const clamp = {display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden'};
const Board = () => e(AbsoluteFill, {style: {background: '#111318', color: '#f3f4f6', fontFamily: font, fontSize: 15, lineHeight: 1.35, padding: D.pad}},
  D.heading ? e('div', {style: {fontSize: 24, fontWeight: 700, height: D.headH, overflow: 'hidden', whiteSpace: 'nowrap', textOverflow: 'ellipsis'}}, D.heading) : null,
  e('div', {style: {display: 'grid', gridTemplateColumns: 'repeat(' + D.cols + ', ' + D.thumbW + 'px)', gap: D.gap}},
    D.cells.map((c) => e('div', {key: c.n, style: {height: D.thumbH + D.textH, overflow: 'hidden'}},
      e(Img, {src: staticFile(c.img), style: {display: 'block', width: D.thumbW, height: D.thumbH, borderRadius: 10, background: '#000'}}),
      e('div', {style: {display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13, color: '#9aa3b2'}},
        e('b', {style: {background: '#ff8a1f', color: '#111', borderRadius: 6, minWidth: 22, height: 22, display: 'inline-flex', alignItems: 'center', justifyContent: 'center'}}, c.n),
        e('span', null, c.time),
        c.title ? e('span', {style: {color: '#f3f4f6', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis'}}, c.title) : null),
      e('div', {style: {marginTop: 6, ...clamp}}, c.line)))));
registerRoot(() => e(Composition, {id: 'KitBoard', component: Board, width: D.W, height: D.H, fps: 30, durationInFrames: 1}));
`);
  const boardUrl = await bundle({entryPoint: path.join(dir, 'entry.jsx'), publicDir: pub, outDir: path.join(dir, 'bundle')});
  const board = await selectComposition({serveUrl: boardUrl, id: 'KitBoard'});
  const png = /\.png$/i.test(out);
  await renderStill({composition: board, serveUrl: boardUrl, frame: 0, output: out, imageFormat: png ? 'png' : 'jpeg', ...(png ? {} : {jpegQuality: 88}), logLevel: 'error'});
  drawn = fs.existsSync(out);
} catch (e) { why = String((e && e.message) || e).split('\n')[0]; }

if (!drawn) {
  // Second road: the stills tiled with ffmpeg, without the words under them. Still a usable sheet.
  const list = path.join(dir, 'tiles.txt');
  fs.writeFileSync(list, stills.map((f) => `file '${f.replace(/'/g, "'\\''")}'\nduration 1`).join('\n'));
  const r = run('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${thumbW}:${thumbH},tile=${cols}x${rows}:padding=12:margin=16:color=0x111318`, '-frames:v', '1', '-q:v', '3', out], {allowFail: true});
  if (r.status === 0 && fs.existsSync(out)) {
    done('STORYBOARD', {file: out, scenes: scenes.length, words_on_sheet: false, why, say: 'The sheet holds the frames only. Give the user the line of each scene in your reply, numbered left to right, top to bottom.', lines: cells.map((c) => `${c.n}. ${c.time} ${c.title}: ${c.line}`)});
    process.exit(0);
  }
  done('STORYBOARD', {file: null, stills, why, say: 'No sheet could be drawn. The stills are fine: show them one by one, in order, with their lines.'});
  process.exit(1);
}
done('STORYBOARD', {file: out, scenes: scenes.length, size: `${W}x${H}`, words_on_sheet: true});
