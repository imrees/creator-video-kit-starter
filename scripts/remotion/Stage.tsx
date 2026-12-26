// Creator Video Kit: the stage for a video with a face and a screen. It decides, moment by moment, who the
// viewer looks at, and moves between the layouts so nothing ever jumps:
//
//   face    the person fills the frame               (they talk, the screen has nothing new)
//   split   the screen, cropped to its content, with the person beside it   (they talk about what is on it)
//   half    the same, but the person gets half the frame   (a look, a reaction, a face worth more room)
//   screen  the screen alone with the person in a small round window, the face bubble   (the screen is the story)
//           `bubble: 'tl' | 'tr' | 'bl' | 'br'` puts it in the corner where the screen is quiet (watch.mjs names it).
//           It has a home and leaves it only when the action needs that corner; then it glides, it never jumps.
//   card    both step back for a full-screen graphic                        (children draw it)
//
// It is built from TWO exports of the same OpenScreen edit, with the same cuts and the same length: one with the
// layout preset "no-webcam" (the screen) and one with "camera-only" (the face). `parts` comes from
// `node kit/watch.mjs screen`, turned into frames; look at stills and correct it by hand where it is wrong.
//
//   <Stage screen="screen.mp4" face="face.mp4" faceShift={0.12}
//          content={{x: 0.3, y: 0.08, w: 0.6, h: 0.8}} faceFocus={{x: 0.5, y: 0.42}}
//          parts={[{from: 0, layout: 'face'}, {from: 300, layout: 'split'}, {from: 900, layout: 'screen'}]}>
//     ...graphics, captions and cards on top; useStage() tells them where the face and the screen are...
//   </Stage>
//
// A part can also carry `zoom` (1.6 pushes in on the face: for a punchline, a stare into the lens, a raised eyebrow;
// only for users who like it playful) and `snap: true` (no glide: the change lands as a cut, on the beat).
// <LiveFace size={120} /> is the person, moving, in a round window: presets use it as a pointer or a signature.
//
// `holds` are beats the kit adds that were never recorded: at frame `at` the footage (picture and sound) stands still
// for `frames` frames and then carries on. A chapter card, a reaction, a joke gets its own moment and covers no
// speech. Everything else (parts, presets, captions) is written on the video's clock, holds included: use
// `afterHolds(sourceFrame, holds)` and `wordsAfterHolds(words, holds, fps)` to move times from the footage onto it.
//
// `cuts` take footage out without a new export: `[{from, to}]` in frames of the footage (the export's own clock), the
// stretch from `from` up to `to` is skipped, with a two-frame sound fade on each side so the join never clicks. `from`
// and `to` on the Stage itself play one stretch of the export (a take split around an inserted video is one export
// on two Stages). Holds then work on the cut footage. To move a time from the footage onto the video's clock use
// `toVideo(sourceFrame, {cuts, from, holds})`, and `wordsOnVideo(words, {cuts, from, holds}, fps)` for word lists:
// words inside a cut are dropped. Do retakes and notes here, not in OpenScreen, when there is a second camera.
//
// A part can carry `crop`: a box of the screen picture, as fractions, shown instead of `content`. It is the close-up
// ("just the file", "just the message box") and the typing zoom (the box the person types into). The window glides
// to the new box like any change. Words on screen must stay readable on a phone: `textCrop()` says how small the box
// has to be. Export the screen at quality "source" with OpenScreen's zooms off when you plan crops.
//
//
// A second camera: `faceB` is the other angle, made by `node kit/angle.mjs` so it has the same length and clock as
// `face` (same cuts, same holds). A part with `angle: 'b'` shows it; a change of angle is always a cut.
//
// `hide` blurs what is private on the screen: the list from checks/hide.json (`private.mjs`), with times in seconds of the
// screen file and boxes as shares of its picture. It stays on its place through every layout, crop and cut. A `CloseUp`
// plays its own clip and knows nothing of this list: never take one from a stretch that is on it.
//
// `mute` silences stretches of the video's clock (`[[from, to]]`, frames), with short fades: a fast-forward carries
// sped-up speech nobody wants to hear.
//
// faceShift moves the camera picture against the sound, in seconds (above zero: later). Take it from
// `node kit/sound.mjs lipsync`. The sound comes from the screen export unless `sound` says otherwise.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Freeze, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Lofi, LofiOptions} from './Lofi';
import {drift, easeInOut, tween} from './motion';
import {useTheme} from './theme';

export type Layout = 'face' | 'split' | 'half' | 'screen' | 'card';
export type Corner = 'tl' | 'tr' | 'bl' | 'br';
export type Move = never;
export type Share = {x: number; y: number; w: number; h: number};
export type Part = {from: number; layout: Layout; side?: 'left' | 'right'; bubble?: Corner; zoom?: number; focus?: {x: number; y: number}; snap?: boolean;
  crop?: Share; move?: Move; angle?: 'a' | 'b'};
export type Cut = {from: number; to: number};
export type Hide = {what?: string; from: number; to: number; box: Share; keys?: ({at: number} & Partial<Share>)[]; choice?: 'blur' | 'show' | 'cut'};
export type Rect = {x: number; y: number; w: number; h: number; r: number; o: number};
type Size = {width: number; height: number};

export type Hold = {at: number; frames: number};
type Seg = {start: number; end: number};
type Live = {src: string; aspect: number; focus: {x: number; y: number}; shiftF: number; look: 'natural' | 'lofi'; lofi?: LofiOptions; holds: Hold[]; segs: Seg[]};

/** The stretches of the footage that are played, in order, after `cuts` and the range `from`..`to`. */
export const keptSegments = (cuts: Cut[] = [], from = 0, to = Infinity): Seg[] => {
  const cs = cuts.map((c) => ({from: Math.max(c.from, from), to: Math.min(c.to, to)})).filter((c) => c.to > c.from).sort((a, b) => a.from - b.from);
  const out: Seg[] = []; let at = from;
  for (const c of cs) { if (c.from > at) out.push({start: at, end: c.from}); at = Math.max(at, c.to); }
  if (to > at) out.push({start: at, end: to});
  return out;
};
/** A frame of the footage on the cut footage's clock, or null when it was cut away. */
export const afterCuts = (sourceFrame: number, cuts: Cut[] = [], from = 0, to = Infinity) => {
  let e = 0; for (const g of keptSegments(cuts, from, to)) { if (sourceFrame >= g.start && sourceFrame < g.end) return e + sourceFrame - g.start; e += g.end - g.start; }
  return null;
};
const sourceAt = (e: number, segs: Seg[]) => { let k = e; for (const g of segs) { if (k < g.end - g.start) return g.start + k; k -= g.end - g.start; } const last = segs[segs.length - 1]; return last ? last.end - 1 : e; };
type Edit = {cuts?: Cut[]; from?: number; to?: number; holds?: Hold[]};
/** A frame of the footage on the video's clock: cuts first, then holds. Null when it was cut away. */
export const toVideo = (sourceFrame: number, {cuts = [], from = 0, to = Infinity, holds = []}: Edit = {}) => {
  const e = afterCuts(sourceFrame, cuts, from, to); return e === null ? null : afterHolds(e, holds);
};
/** Word times from `sound.mjs words` (seconds in the footage) on the video's clock. Words inside a cut are dropped. */
export const wordsOnVideo = <T extends {s: number; e?: number}>(words: T[], edit: Edit = {}, fps = 30): T[] =>
  words.flatMap((w) => { const s = toVideo(Math.round(w.s * fps), edit); if (s === null) return [];
    const e = w.e === undefined ? null : toVideo(Math.max(Math.round(w.s * fps), Math.round(w.e * fps) - 1), edit);
    return [{...w, s: s / fps, ...(w.e === undefined ? {} : {e: ((e ?? s) + 1) / fps})}]; });

/** A frame of the footage, moved onto the video's clock (every hold before it pushes it later). */
export const afterHolds = (sourceFrame: number, holds: Hold[] = []) => {
  let f = sourceFrame; for (const h of [...holds].sort((a, b) => a.at - b.at)) if (h.at <= f) f += h.frames; return f;
};
/** The other way: which frame of the footage is on screen at this frame of the video. */
export const footageFrame = (videoFrame: number, holds: Hold[] = []) => {
  let f = videoFrame; for (const h of [...holds].sort((a, b) => a.at - b.at)) if (h.at < videoFrame) f -= Math.min(h.frames, videoFrame - h.at); return f;
};
/** Which frame of the export the Stage shows at this frame of the video (holds and cuts taken into account). */
export const sourceFrameAt = (videoFrame: number, live: {holds: Hold[]; segs: Seg[]}) => sourceAt(footageFrame(videoFrame, live.holds), live.segs);
/** Word times from `sound.mjs words` (seconds in the footage), moved onto the video's clock. */
export const wordsAfterHolds = <T extends {s: number; e?: number}>(words: T[], holds: Hold[] = [], fps = 30): T[] =>
  words.map((w) => ({...w, s: afterHolds(Math.round(w.s * fps), holds) / fps, ...(w.e === undefined ? {} : {e: afterHolds(Math.round(w.e * fps), holds) / fps})}));

/** Footage that plays on the video's clock: cut stretches skipped, standing still during each hold, `mute` stretches
 *  silent. `shiftF` moves the picture later. */
export const Footage: React.FC<{src: string; holds?: Hold[]; segs?: Seg[]; shiftF?: number; muted?: boolean; volume?: number; mute?: [number, number][]; style?: React.CSSProperties}> =
  ({src, holds = [], segs = [{start: 0, end: Infinity}], shiftF = 0, muted, volume = 1, mute = [], style}) => {
  const {durationInFrames} = useVideoConfig();
  const items: {at: number; len: number; src: number; freeze?: boolean; fadeIn?: boolean; fadeOut?: boolean}[] = [];
  const play = (e0: number, len: number, v0: number) => { // one stretch of the cut footage, split where the cuts are
    let e = e0, v = v0, left = len;
    while (left > 0) {
      let k = e, i = 0; while (i < segs.length - 1 && k >= segs[i].end - segs[i].start) { k -= segs[i].end - segs[i].start; i++; }
      const g = segs[i], room = g.end - g.start - k, n = Math.max(1, Math.min(left, room));
      items.push({at: v, len: n, src: g.start + k, fadeIn: k === 0 && (i > 0 || g.start > 0), fadeOut: n === room && i < segs.length - 1});
      e += n; v += n; left -= n;
    }
  };
  let v = 0, e = 0;
  for (const h of [...holds].sort((a, b) => a.at - b.at)) {
    if (h.at > v) { play(e, h.at - v, v); e += h.at - v; v = h.at; }
    items.push({at: h.at, len: h.frames, src: sourceAt(e, segs), freeze: true}); v = h.at + h.frames;
  }
  if (durationInFrames > v) play(e, durationInFrames - v, v);
  const quietAt = (f: number) => mute.reduce((q, [a, b]) => Math.min(q, f < a - 3 || f > b + 3 ? 1 : f < a ? (a - f) / 3 : f > b ? (f - b) / 3 : 0), 1);
  return <>{items.map((it, i) => {
    const vol = (f: number) => volume * quietAt(it.at + f) * (it.fadeIn ? Math.min(1, (f + 1) / 3) : 1) * (it.fadeOut ? Math.min(1, (it.len - f) / 3) : 1);
    const clip = <OffthreadVideo src={staticFile(src)} startFrom={Math.max(0, it.src - shiftF)} muted={!!muted || it.freeze} volume={vol} style={style} />;
    return <Sequence key={i} from={it.at} durationInFrames={it.len} layout="none">{it.freeze ? <Freeze frame={0}>{clip}</Freeze> : clip}</Sequence>;
  })}</>;
};

/** How small a `crop` box must be for words on the screen to read on a phone. `linePx`: the height of one line of the
 *  text in the screen picture, in its own pixels (measure it on a still); `sourceHeight`: that picture's height.
 *  `target` is the share of the video's height a line should take: 0.05 for 16:9, 0.03 for 9:16. Returns the largest
 *  crop height (a fraction) and how much the picture is enlarged; above about 2, use a PromptCard instead. */
export const textCrop = ({linePx, sourceHeight, frameHeight = 1080, windowShare = 0.94, target = 0.05}: {linePx: number; sourceHeight: number; frameHeight?: number; windowShare?: number; target?: number}) => {
  const h = Math.min(1, (linePx * windowShare) / (target * sourceHeight)), enlarge = (windowShare * frameHeight) / (h * sourceHeight);
  return {h, enlarge, ok: enlarge <= 2};
};
const StageCtx = createContext<{face: Rect; screen: Rect; layout: Layout; deep?: boolean; live?: Live}>({face: {x: 0, y: 0, w: 0, h: 0, r: 0, o: 0}, screen: {x: 0, y: 0, w: 0, h: 0, r: 0, o: 0}, layout: 'face'});
/** Where the face and the screen are right now, in pixels. Place captions and callouts with it. */
export const useStage = () => useContext(StageCtx);

// `ca` is the shape of what the screen shows (width over height of the content box): its window takes that shape,
// so there are never empty bands around it.
const place = (layout: Layout, side: 'left' | 'right', W: number, H: number, radius: number, ca: number, bubble?: Corner): {face: Rect; screen: Rect} => {
  const m = Math.round(Math.min(W, H) * 0.05), tall = H > W;
  const fit = (w: number, h: number) => (w / h > ca ? {w: h * ca, h} : {w, h: w / ca});
  if (layout === 'face') return {face: {x: 0, y: 0, w: W, h: H, r: 0, o: 1}, screen: {x: side === 'left' ? W + m : -W * 0.4, y: H * 0.3, w: W * 0.4, h: (W * 0.4) / ca, r: radius, o: 0}};
  if (layout === 'card') return {face: {x: W * 0.36, y: H * 0.36, w: W * 0.28, h: H * 0.28, r: radius, o: 0}, screen: {x: W * 0.3, y: H * 0.3, w: W * 0.4, h: (W * 0.4) / ca, r: radius, o: 0}};
  if (tall) {
    if (layout === 'split' || layout === 'half') { const s = fit(W - 2 * m, H * (layout === 'half' ? 0.36 : 0.5) - m * 2.5), top = m * 2;
      return {screen: {x: (W - s.w) / 2, y: top, w: s.w, h: s.h, r: radius, o: 1}, face: {x: m, y: top + s.h + m * 0.6, w: W - 2 * m, h: H - (top + s.h + m * 0.6) - m * 2, r: radius, o: 1}}; }
    const s = fit(W - 2 * m, H * 0.62), b = W * 0.34, top = (H - s.h) / 2 - H * 0.05;
    return {screen: {x: (W - s.w) / 2, y: top, w: s.w, h: s.h, r: radius, o: 1}, face: {x: W - b - m, y: top + s.h - b * 0.3, w: b, h: b, r: b / 2, o: 1}};
  }
  if (layout === 'split' || layout === 'half') {
    const gap = Math.round(m * 0.6), h0 = H - 2 * m, fmin = Math.round(layout === 'half' ? (W - 2 * m - gap) / 2 : W * (ca > 1.5 ? 0.24 : 0.3));
    const s = fit(W - 2 * m - gap - fmin, h0), fw = Math.min(W * (layout === 'half' ? 0.5 : 0.42), W - 2 * m - gap - s.w), fh = layout === 'half' ? h0 : Math.max(s.h, h0 * 0.74);
    const left = (W - (s.w + gap + fw)) / 2, sy = (H - s.h) / 2, fy = (H - fh) / 2;
    return side === 'right' ? {face: {x: left, y: fy, w: fw, h: fh, r: radius, o: 1}, screen: {x: left + fw + gap, y: sy, w: s.w, h: s.h, r: radius, o: 1}}
      : {screen: {x: left, y: sy, w: s.w, h: s.h, r: radius, o: 1}, face: {x: left + s.w + gap, y: fy, w: fw, h: fh, r: radius, o: 1}};
  }
  const sm = Math.round(m * 0.6), s = fit(W - 2 * sm, H - 2 * sm), b = Math.round(H * 0.27);
  const at = bubble ?? (side === 'right' ? 'bl' : 'br'); // the face bubble sits in the corner where the screen is quiet
  return {screen: {x: (W - s.w) / 2, y: (H - s.h) / 2, w: s.w, h: s.h, r: radius * 0.7, o: 1}, face: {x: at[1] === 'l' ? m : W - b - m, y: at[0] === 't' ? m : H - b - m, w: b, h: b, r: b / 2, o: 1}};
};
/** Where a hidden box is at this second of the recording: it follows its `keys` when the page scrolls under it. */
const hideBox = (h: Hide, t: number): Share => {
  let b = h.box; (h.keys ?? []).forEach((k, i, ks) => { const p = i ? {...h.box, ...ks[i - 1]} : h.box, q = {...h.box, ...k}, a = i ? ks[i - 1].at : h.from;
    if (t >= a) { const e = Math.min(1, (t - a) / Math.max(0.01, k.at - a)); b = {x: p.x + (q.x - p.x) * e, y: p.y + (q.y - p.y) * e, w: p.w + (q.w - p.w) * e, h: p.h + (q.h - p.h) * e}; } });
  return b;
};
const mix = (a: Rect, b: Rect, t: number): Rect => ({x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, r: a.r + (b.r - a.r) * t, o: a.o + (b.o - a.o) * t});

export const Stage: React.FC<{
  screen: string; face: string; parts: Part[];
  content?: Share | null; faceFocus?: {x: number; y: number}; faceZoom?: number;
  screenSize?: Size; faceSize?: Size; faceShift?: number; look?: 'natural' | 'lofi';
  sound?: 'screen' | 'face' | 'none'; volume?: number; screenBackground?: string; move?: number; lofi?: LofiOptions; holds?: Hold[];
  cuts?: Cut[]; from?: number; to?: number; mute?: [number, number][]; hide?: Hide[];
  faceB?: string; faceBSize?: Size; faceBFocus?: {x: number; y: number}; children?: React.ReactNode;
}> = ({screen, face, parts, content, faceFocus = {x: 0.5, y: 0.42}, faceZoom = 1, screenSize = {width: 16, height: 9}, faceSize = {width: 16, height: 9},
  faceShift = 0, look = 'natural', sound = 'screen', volume = 1, screenBackground = '#ffffff', move = 0.6, lofi, holds = [],
  cuts = [], from: start = 0, to: stop = Infinity, mute = [], hide = [], faceB, faceBSize = {width: 16, height: 9}, faceBFocus, children}) => {
  const segs = React.useMemo(() => keptSegments(cuts, start, stop), [JSON.stringify(cuts), start, stop]);
  const frame = useCurrentFrame();
  const {width: W, height: H, fps, durationInFrames} = useVideoConfig();
  const theme = useTheme();
  const ps = [...parts].sort((a, b) => a.from - b.from);
  let i = 0; while (i < ps.length - 1 && frame >= ps[i + 1].from) i++;
  const now = ps[i] ?? {from: 0, layout: 'face' as Layout}, before = ps[Math.max(0, i - 1)] ?? now;
  const full = {x: 0, y: 0, w: 1, h: 1}, base = content ?? full, sa = screenSize.width / screenSize.height;
  const cB = before.crop ?? base, cN = now.crop ?? base, aspect = (b: Share) => (b.w * sa) / b.h;
  const R = theme.radius * (H / 1080);
  const to = place(now.layout, now.side ?? 'left', W, H, R, aspect(cN), now.bubble), from = place(before.layout, before.side ?? 'left', W, H, R, aspect(cB), before.bubble);
  const angleCut = (before.angle ?? 'a') !== (now.angle ?? 'a');
  const t = i === 0 || now.snap || angleCut ? 1 : tween(frame, now.from, now.from + Math.round(move * fps), 0, 1, easeInOut);
  const c = {x: cB.x + (cN.x - cB.x) * t, y: cB.y + (cN.y - cB.y) * t, w: cB.w + (cN.w - cB.w) * t, h: cB.h + (cN.h - cB.h) * t};
  // the slow documentary moves: a factor on the zoom and a sideways shift of the focus, over the part's own length
  const endOf = (k: number) => (k + 1 < ps.length ? ps[k + 1].from : durationInFrames);
  const moveAt = (p: Part, k: number, f: number) => {
    return {z: 1, dx: 0};
  };
  const mB = moveAt(before, Math.max(0, i - 1), Math.min(frame, now.from)), mN = moveAt(now, i, frame);
  const zB = (before.zoom ?? 1) * mB.z, zN = (now.zoom ?? 1) * mN.z;
  const zoom = faceZoom * (zB + (zN - zB) * t), dx = mB.dx + (mN.dx - mB.dx) * t;
  const ff = (now.angle ?? 'a') === 'b' && faceBFocus ? faceBFocus : faceFocus, bf0 = (before.angle ?? 'a') === 'b' && faceBFocus ? faceBFocus : faceFocus;
  const bf = before.focus ?? bf0, nf = now.focus ?? ff, focus = {x: bf.x + (nf.x - bf.x) * t + dx, y: bf.y + (nf.y - bf.y) * t};
  const f = mix(from.face, to.face, t), s = mix(from.screen, to.screen, t);
  // a short dip in size in the middle of a move, so the change of layout reads as one gesture
  const dip = 1 - 0.025 * Math.sin(Math.PI * t), breathe = drift(frame, fps, 0.012, 11);

  // the face: fill its window, keep the eyes where `faceFocus` says
  const useB = !!faceB && (now.angle ?? 'a') === 'b', fsz = useB ? faceBSize : faceSize;
  const fa = fsz.width / fsz.height, fs = Math.max(f.w / fa, f.h) * zoom * breathe, fw = fs * fa, fh = fs;
  const fx = Math.min(0, Math.max(f.w - fw, f.w / 2 - focus.x * fw)), fy = Math.min(0, Math.max(f.h - fh, f.h / 2 - focus.y * fh));
  // the screen: fit the content box into its window, the plain edges fall outside
  const ss = Math.min(s.w / (c.w * sa), s.h / c.h), sw = ss * sa, sh = ss;
  const sx = s.w / 2 - (c.x + c.w / 2) * sw, sy = s.h / 2 - (c.y + c.h / 2) * sh;

  const shiftF = Math.round(faceShift * fps);
  const faceStyle: React.CSSProperties = {position: 'absolute', left: fx, top: fy, width: fw, height: fh, maxWidth: 'none'};
  const faceVideo = useB ? <Footage src={faceB as string} holds={holds} segs={segs} shiftF={shiftF} muted style={faceStyle} />
    : <Footage src={face} holds={holds} segs={segs} shiftF={shiftF} muted={sound !== 'face'} volume={volume} mute={mute} style={faceStyle} />;
  const unseen: React.CSSProperties = {position: 'absolute', width: 2, height: 2, opacity: 0};
  const shadow = (r: Rect) => (r.w >= W - 1 ? 'none' : `0 ${H * 0.02}px ${H * 0.06}px rgba(0,0,0,0.45), 0 0 0 ${Math.max(1, H / 540)}px rgba(255,255,255,0.08)`);
  return (
    <AbsoluteFill style={{background: `radial-gradient(120% 120% at 20% 0%, color-mix(in srgb, ${theme.dark} 88%, #fff), ${theme.dark} 60%)`, overflow: 'hidden'}}>
      {s.o > 0.01 ? <div style={{position: 'absolute', left: s.x, top: s.y, width: s.w, height: s.h, borderRadius: s.r, overflow: 'hidden', opacity: s.o, background: screenBackground, boxShadow: shadow(s), transform: `scale(${dip})`}}>
        <Footage src={screen} holds={holds} segs={segs} muted={sound !== 'screen'} volume={volume} mute={mute} style={{position: 'absolute', left: sx, top: sy, width: sw, height: sh, maxWidth: 'none'}} />
        {hide.filter((q) => (q.choice ?? 'blur') === 'blur').map((q, n) => { const at = sourceFrameAt(frame, {holds, segs}) / fps; if (at < q.from - 0.15 || at > q.to + 0.15) return null;
          const b = hideBox(q, at), pad = Math.max(3, sh * 0.003); return <div key={n} style={{position: 'absolute', left: sx + b.x * sw - pad, top: sy + b.y * sh - pad, width: b.w * sw + pad * 2, height: b.h * sh + pad * 2, borderRadius: pad * 2, backdropFilter: `blur(${Math.max(9, b.h * sh * 0.32)}px)`, background: 'rgba(128,128,128,0.14)'}} />; })}
      </div> : (sound === 'screen' ? <Footage src={screen} holds={holds} segs={segs} volume={volume} mute={mute} style={unseen} /> : null)}
      {f.o > 0.01 ? <div style={{position: 'absolute', left: f.x, top: f.y, width: f.w, height: f.h, borderRadius: f.r, overflow: 'hidden', opacity: f.o, background: '#000', boxShadow: shadow(f), transform: `scale(${dip})`}}>
        {look === 'lofi' ? <Lofi {...lofi}>{faceVideo}</Lofi> : faceVideo}
      </div> : null}
      {sound === 'face' && (f.o <= 0.01 || useB) ? <Footage src={face} holds={holds} segs={segs} shiftF={shiftF} volume={volume} mute={mute} style={unseen} /> : null}
      <StageCtx.Provider value={{face: f, screen: s, layout: now.layout, deep: !!now.move, live: {src: face, aspect: faceSize.width / faceSize.height, focus: faceFocus, shiftF, look, lofi, holds, segs}}}><AbsoluteFill>{children}</AbsoluteFill></StageCtx.Provider>
    </AbsoluteFill>
  );
};

/** Turn the plan from `watch.mjs screen` (seconds) into parts (frames). `wait` stretches should already be cut. */
export const partsFromPlan = (plan: {from: number; layout: string; bubble?: string}[], fps: number): Part[] =>
  plan.map((p) => ({from: Math.round(p.from * fps), layout: (p.layout === 'wait' ? 'screen' : p.layout) as Layout, ...(p.bubble ? {bubble: p.bubble as Corner} : {})}));

/** The person, live, in a round window of `size` pixels: the same camera picture the stage shows, in step with it.
 *  Inside a <Stage> only. Use it where a still of the face would do, and let it move: a pointer on a journey line,
 *  a signature on the end card, a reaction beside a number. */
export const LiveFace: React.FC<{size: number; zoom?: number; ring?: number; ringColor?: string; style?: React.CSSProperties}> = ({size, zoom = 1.5, ring = 0.055, ringColor = '#fff', style}) => {
  const {live} = useStage();
  if (!live) return null;
  const inner = size * (1 - ring * 2), h = inner * zoom, w = h * live.aspect;
  const x = Math.min(0, Math.max(inner - w, inner / 2 - live.focus.x * w)), y = Math.min(0, Math.max(inner - h, inner / 2 - live.focus.y * h));
  const timed = <Footage src={live.src} holds={live.holds} segs={live.segs} shiftF={live.shiftF} muted style={{position: 'absolute', left: x, top: y, width: w, height: h, maxWidth: 'none'}} />;
  return (
    <div style={{width: size, height: size, borderRadius: '50%', background: ringColor, padding: size * ring, boxSizing: 'border-box', boxShadow: `0 ${size * 0.08}px ${size * 0.22}px rgba(0,0,0,0.5)`, ...style}}>
      <div style={{position: 'relative', width: inner, height: inner, borderRadius: '50%', overflow: 'hidden', background: '#000'}}>
        {live.look === 'lofi' ? <Lofi {...live.lofi} leak={0} stamp={false}>{timed}</Lofi> : timed}
      </div>
    </div>
  );
};
