// Creator Video Kit: parts for the things a screen recording cannot show well by itself. Each is a layer you switch
// on between two frames (`from`, `to`), on the theme, with the kit's motion rules (things arrive with a small
// overshoot, leave faster than they came, and keep breathing while held). Put them inside <Stage> or over any video.
//
//   PromptCard     what the person typed, redrawn large and typed out, so it reads on a phone     (the typing zoom's twin)
//   CloseUp        a card that plays a small piece of the screen, with a ring on what matters    ("just the file")
//   Keys           key caps that press down on their frames                                         (Cmd+S, a shortcut)
//   Meme           a GIF in a tilted card over the running video, with an optional caption          (a reaction beat)
//
// They come from the demo video of 17 Dec 2026, where they were written by hand after the maker's notes. Every word on
// them is the speaker's or approved by the user. All times are frames.
import React from 'react';
import {Img, Loop, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {arrive, drift, easeIn, easeInOut, easeOut, leave, tween} from './motion';
import {useTheme} from './theme';

type Span = {from: number; to: number};
const useOn = ({from, to}: Span) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return {frame, fps, W: width, H: height, u: (width < height ? width : height) / 1080, on: frame >= from && frame <= to + Math.round(fps * 0.35),
    k: arrive(frame, from, fps, 0.45), out: frame >= to ? leave(frame, to, fps, 0.25) : 1};
};

/** What the person typed, in a big message box, typed out character by character between `typeFrom` and `typeTo`
 *  (take them from the keyboard sound or the screen). Use it where the typing zoom cannot make the words big enough:
 *  always in a vertical video, and whenever `textCrop()` says the picture would be enlarged more than twice.
 *  `label` is a small word above the box, such as the app's name in plain text; never draw another company's logo. */
export const PromptCard: React.FC<Span & {text: string; typeFrom?: number; typeTo?: number; label?: string; y?: number; send?: number}> =
  ({from, to, text, typeFrom, typeTo, label, y, send}) => {
  const s = useOn({from, to}), t = useTheme();
  if (!s.on) return null;
  const a = typeFrom ?? from + 6, b = typeTo ?? a + Math.round(text.length * 1.2);
  const n = Math.round(tween(s.frame, a, b, 0, text.length, (x) => x)), typed = text.slice(0, n), typing = s.frame < b;
  const caret = typing || Math.floor(s.frame / (s.fps * 0.5)) % 2 === 0;
  const tall = s.H > s.W, w = s.W * (tall ? 0.88 : 0.72), font = (tall ? 62 : 66) * s.u * (text.length > 120 ? 0.8 : 1);
  const sent = send !== undefined && s.frame >= send ? arrive(s.frame, send, s.fps, 0.35) : 0;
  return (
    <div style={{position: 'absolute', left: (s.W - w) / 2, top: y ?? s.H * (tall ? 0.36 : 0.3), width: w, opacity: Math.min(1, s.k * 1.4) * s.out,
      transform: `translateY(${(1 - s.k) * 40 * s.u - sent * 30 * s.u}px) scale(${(0.94 + 0.06 * Math.min(1.04, s.k)) * drift(s.frame, s.fps, 0.006, 9)})`}}>
      {label ? <div style={{font: `700 ${30 * s.u}px/1 ${t.font}`, color: '#fff', opacity: 0.75, marginBottom: 16 * s.u, marginLeft: 8 * s.u}}>{label}</div> : null}
      <div style={{background: t.paper, color: t.ink, borderRadius: t.radius * s.u * 1.2, padding: `${34 * s.u}px ${40 * s.u}px`, boxShadow: `0 ${24 * s.u}px ${70 * s.u}px rgba(0,0,0,0.5)${sent ? `, 0 0 0 ${6 * s.u * Math.min(1, sent)}px ${t.accent}` : ''}`,
        font: `600 ${font}px/1.25 ${t.font}`, letterSpacing: -0.5 * s.u, minHeight: font * 1.25, whiteSpace: 'pre-wrap'}}>
        {typed}<span style={{display: 'inline-block', width: 5 * s.u, height: font * 1.05, marginLeft: 4 * s.u, verticalAlign: -font * 0.18, background: t.accent, opacity: caret && !sent ? 1 : 0}} />
      </div>
    </div>
  );
};

/** A close-up of the screen in a card: `src` is a short clip of the screen (cut from the RAW recording, which has no
 *  OpenScreen zooms baked in; its path is the asset's `originalPath`), `crop` the part of it to show, as fractions.
 *  `ring` circles what matters, in the card's own pixels. Place the card where the face is not. */
export const CloseUp: React.FC<Span & {src: string; startFrom?: number; crop?: {x: number; y: number; w: number; h: number}; x: number; y: number; w: number; h: number;
  tilt?: number; ring?: {x: number; y: number; r: number; at?: number}}> = ({from, to, src, startFrom = 0, crop, x, y, w, h, tilt = 2, ring}) => {
  const s = useOn({from, to}), t = useTheme();
  if (!s.on) return null;
  const c = crop ?? {x: 0, y: 0, w: 1, h: 1}, vw = w / c.w, vh = h / c.h;
  const pulse = ring ? arrive(s.frame, ring.at ?? from + 10, s.fps, 0.5) : 0, beat = 1 + 0.03 * Math.sin((s.frame - from) / 7);
  return (
    <div style={{position: 'absolute', left: x, top: y, width: w, height: h, opacity: Math.min(1, s.k * 1.4) * s.out, transform: `translateY(${(1 - s.k) * 40 * s.u}px) rotate(${tilt * s.k}deg) scale(${(0.9 + 0.1 * Math.min(1.05, s.k)) * (0.94 + 0.06 * s.out)})`}}>
      <div style={{position: 'absolute', inset: 0, borderRadius: t.radius * s.u, overflow: 'hidden', border: `${8 * s.u}px solid ${t.paper}`, boxShadow: `0 ${30 * s.u}px ${80 * s.u}px rgba(0,0,0,0.55)`, background: '#fff'}}>
        <Sequence from={from} layout="none"><OffthreadVideo src={staticFile(src)} startFrom={startFrom} muted style={{position: 'absolute', left: -c.x * vw, top: -c.y * vh, width: vw, height: vh, maxWidth: 'none'}} /></Sequence>
      </div>
      {ring ? <div style={{position: 'absolute', left: ring.x - ring.r, top: ring.y - ring.r, width: ring.r * 2, height: ring.r * 2, borderRadius: '50%', border: `${8 * s.u}px solid ${t.accent}`, boxShadow: `0 0 ${28 * s.u}px ${t.accent}aa`, opacity: Math.min(1, pulse * 1.5), transform: `scale(${(1.5 - 0.5 * Math.min(1.06, pulse)) * beat})`}} /> : null}
    </div>
  );
};

/** Key caps that press down on their frames, one after the other: `keys={[{label: '⌘', sub: 'command', at: 312}, {label: 'U', at: 318}]}`.
 *  Pair each press with a thud from `sfx.mjs`. A recorder cannot see the keyboard; this is how the viewer does. */
export const Keys: React.FC<Span & {keys: {label: string; sub?: string; at: number; up?: number}[]; x?: number; y?: number; size?: number}> = ({from, to, keys, x, y, size = 150}) => {
  const s = useOn({from, to}), t = useTheme();
  if (!s.on) return null;
  const z = size * s.u, down = (at: number, up: number) => Math.max(0, tween(s.frame, at, at + 4, 0, 1, easeOut) - tween(s.frame, up, up + 6, 0, 1, easeInOut));
  const total = keys.length * z + (keys.length - 1) * z * 0.6;
  return (
    <div style={{position: 'absolute', left: x ?? (s.W - total) / 2, top: y ?? s.H * 0.62, display: 'flex', alignItems: 'center', gap: z * 0.14, opacity: s.out, filter: `drop-shadow(0 ${18 * s.u}px ${30 * s.u}px rgba(0,0,0,0.55))`}}>
      {keys.map((k, i) => { const a = arrive(s.frame, from + i * 4, s.fps, 0.4), p = down(k.at, k.up ?? k.at + 14);
        return <React.Fragment key={i}>
          {i ? <div style={{font: `800 ${z * 0.42}px/1 ${t.font}`, color: '#fff', opacity: Math.min(1, s.k * 1.4)}}>+</div> : null}
          <div style={{position: 'relative', width: z, height: z + 14 * s.u, opacity: Math.min(1, a * 1.4), transform: `translateY(${(1 - a) * 30 * s.u}px) scale(${0.8 + 0.2 * Math.min(1.06, a)})`}}>
            <div style={{position: 'absolute', left: 0, top: 14 * s.u, width: z, height: z, borderRadius: z * 0.2, background: 'rgba(0,0,0,0.35)'}} />
            <div style={{position: 'absolute', left: 0, top: p * 11 * s.u, width: z, height: z, borderRadius: z * 0.2, background: p > 0.5 ? t.accent : t.paper, border: `${4 * s.u}px solid ${t.ink}`, boxSizing: 'border-box',
              display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: t.ink, font: `800 ${z * (k.label.length > 2 ? 0.26 : 0.46)}px/1 ${t.font}`}}>
              {k.label}{k.sub ? <div style={{font: `600 ${z * 0.13}px/1 ${t.font}`, marginTop: z * 0.05, opacity: 0.7}}>{k.sub}</div> : null}
            </div>
          </div>
        </React.Fragment>; })}
    </div>
  );
};

/** A GIF (as an mp4 from GIPHY, see the guide) in a tilted white card over the running video, for a second or two.
 *  `len` is the clip's length in frames, so it loops cleanly. Place it where the face is not. */
export const Meme: React.FC<Span & {src: string; len: number; x: number; y: number; w?: number; tilt?: number; caption?: string}> = ({from, to, src, len, x, y, w = 420, tilt = 5, caption}) => {
  const s = useOn({from, to}), t = useTheme();
  if (!s.on) return null;
  const k = arrive(s.frame, from, s.fps, 0.3), out = s.frame >= to ? leave(s.frame, to, s.fps, 0.2) : 1, ww = w * s.u;
  return (
    <div style={{position: 'absolute', left: x, top: y, width: ww, borderRadius: 22 * s.u, overflow: 'hidden', border: `${8 * s.u}px solid #fff`, boxShadow: `0 ${20 * s.u}px ${60 * s.u}px rgba(0,0,0,0.55)`, background: '#fff',
      transform: `rotate(${tilt * k}deg) scale(${(0.6 + 0.4 * Math.min(1.08, k)) * (0.9 + 0.1 * out)})`, opacity: Math.min(1, k * 1.5) * out}}>
      {caption ? <div style={{padding: `${10 * s.u}px ${14 * s.u}px ${14 * s.u}px`, textAlign: 'center', font: `800 ${ww * 0.075}px/1.1 ${t.font}`, color: '#111', background: '#fff'}}>{caption}</div> : null}
      <Sequence from={from} layout="none"><Loop durationInFrames={Math.max(1, len)} layout="none"><OffthreadVideo src={staticFile(src)} muted style={{display: 'block', width: '100%'}} /></Loop></Sequence>
    </div>
  );
};
