// Creator Video Kit Starter: the plain set. Flat colour, one typeface, a fade and a short slide. Each part is a full-frame
// layer you switch on between two frames (`from`, `to`). Put them inside <Stage> or over any video.
//
//   TitleCard     the opening: what this video is
//   ChapterCard   a number and a title between two parts of the video
//   ChapterBar    a thin line at the top that shows how far the video is, chapter by chapter (long videos)
//   KeyLine       the sentence worth remembering, low on the frame
//   ListBeside    points that appear beside the speaker as they are said
//   Compare       this against that, as two cards
//   Callout       a ring and a label on something in the picture
//   LowerThird    a name and a role
//   Label         a small label for a section or a step
//   FastForward   a badge while a wait is sped up
//   EndCard       the last seconds: what to do next
//   MadeWith      the closing card of a Starter video, two seconds, after the end card
//
// A part is a starting point, never a limit: when a line needs something that is not here, build it in the same plain style.
// Every word on them is the speaker's or approved by the user. Anything a viewer must read stays a second and a half.
import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {arrive, easeOut, leave, stagger, tween} from './motion';
import {LiveFace, useStage} from './Stage';
import {useTheme} from './theme';

type Span = {from: number; to: number};
const useSpan = ({from, to}: Span) => {
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  return {frame, fps, W: width, H: height, tall: height > width, u: (width < height ? width : height) / 1080, on: frame >= from && frame <= to + Math.round(fps * 0.35),
    out: frame >= to ? leave(frame, to, fps, 0.3) : 1, pop: (i = 0, gap = 3) => arrive(frame, stagger(from, i, gap), fps)};
};
const slide = (k: number, px: number): React.CSSProperties => ({opacity: k, transform: `translateY(${(1 - k) * px}px)`});
/** Black or white, whichever reads better on this colour. */
const on = (hex: string) => { const m = /^#?([0-9a-f]{6})$/i.exec(hex); if (!m) return '#14171C'; const n = parseInt(m[1], 16); return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) > 150 ? '#14171C' : '#FFFFFF'; };

export const TitleCard: React.FC<Span & {title: string; kicker?: string; logo?: string}> = ({from, to, title, kicker, logo}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  return (
    <AbsoluteFill style={{background: t.accent, opacity: s.out, justifyContent: 'center', padding: `0 ${(s.tall ? 90 : 150) * s.u}px`, fontFamily: t.font, color: on(t.accent)}}>
      {logo ? <Img src={staticFile(logo)} style={{height: 90 * s.u, width: 'auto', alignSelf: 'flex-start', marginBottom: 50 * s.u, opacity: s.pop()}} /> : null}
      {kicker ? <div style={{font: `600 ${32 * s.u}px/1.2 ${t.font}`, opacity: 0.6 * s.pop(), marginBottom: 24 * s.u}}>{kicker}</div> : null}
      <div style={{font: `700 ${(s.tall ? 88 : 104) * s.u}px/1.08 ${t.font}`, letterSpacing: -2 * s.u, ...slide(s.pop(1), 16 * s.u)}}>{title}</div>
      <div style={{height: 8 * s.u, background: on(t.accent), marginTop: 44 * s.u, width: tween(s.frame, from + 6, from + 6 + Math.round(s.fps * 0.5), 0, 180 * s.u, easeOut)}} />
    </AbsoluteFill>
  );
};

export const ChapterCard: React.FC<Span & {n: number | string; title: string; kicker?: string}> = ({from, to, n, title, kicker}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  return (
    <AbsoluteFill style={{background: t.accent, opacity: s.pop() * s.out, justifyContent: 'center', padding: `0 ${(s.tall ? 90 : 150) * s.u}px`, fontFamily: t.font, color: on(t.accent)}}>
      <div style={{font: `600 ${40 * s.u}px/1 ${t.font}`, fontVariantNumeric: 'tabular-nums', ...slide(s.pop(1), 16 * s.u)}}>{n}{kicker ? `  ${kicker}` : ''}</div>
      <div style={{font: `700 ${(s.tall ? 84 : 100) * s.u}px/1.08 ${t.font}`, letterSpacing: -2 * s.u, marginTop: 26 * s.u, ...slide(s.pop(2), 16 * s.u)}}>{title}</div>
    </AbsoluteFill>
  );
};

export const ChapterBar: React.FC<{chapters: {title: string; from: number}[]; showTitle?: boolean}> = ({chapters}) => {
  const frame = useCurrentFrame();
  const {durationInFrames: D, width: W, height: H} = useVideoConfig();
  const t = useTheme(), u = H / 1080, cs = [...chapters].sort((a, b) => a.from - b.from);
  return (
    <div style={{position: 'absolute', left: 0, top: 0, width: W, height: 6 * u, background: 'rgba(255,255,255,0.2)'}}>
      <div style={{height: '100%', width: (frame / D) * W, background: t.accent}} />
      {cs.slice(1).map((c, j) => <div key={j} style={{position: 'absolute', left: (c.from / D) * W - u, top: 0, width: 3 * u, height: 6 * u, background: t.dark}} />)}
    </div>
  );
};

export const KeyLine: React.FC<Span & {text: string; accent?: string; y?: number}> = ({from, to, text, accent, y}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  const size = Math.min(72, 1500 / Math.max(14, text.length) * 1.8) * s.u;
  return (
    <div style={{position: 'absolute', left: s.W * 0.08, width: s.W * 0.84, top: s.H * (y ?? (s.tall ? 0.64 : 0.76)), display: 'flex', justifyContent: 'center', opacity: s.out}}>
      <div style={{background: t.paper, color: t.ink, borderRadius: 14 * s.u, padding: `${22 * s.u}px ${36 * s.u}px`, font: `700 ${size}px/1.15 ${t.font}`, letterSpacing: -1 * s.u, textAlign: 'center', ...slide(s.pop(), 16 * s.u)}}>
        {text.split(' ').map((w, i) => { const hot = accent && w.toLowerCase().replace(/[^a-z0-9']/g, '') === accent.toLowerCase();
          return <React.Fragment key={i}>{i ? ' ' : ''}<span style={hot ? {background: t.accent, color: on(t.accent), borderRadius: 6 * s.u, padding: `0 ${10 * s.u}px`} : undefined}>{w}</span></React.Fragment>; })}
      </div>
    </div>
  );
};

export const ListBeside: React.FC<Span & {title?: string; items: {text: string; at: number}[]; side?: 'left' | 'right'}> = ({from, to, title, items, side = 'right'}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  const box: React.CSSProperties = s.tall ? {left: 60 * s.u, right: 60 * s.u, top: s.H * 0.09} : {[side]: 70 * s.u, top: '50%', width: s.W * 0.4, marginTop: -((title ? 60 : 0) + items.length * 84 + 88) * s.u / 2};
  return (
    <div style={{position: 'absolute', ...box, background: t.paper, color: t.ink, borderRadius: 18 * s.u, padding: `${44 * s.u}px ${48 * s.u}px`, fontFamily: t.font, opacity: s.pop() * s.out}}>
      {title ? <div style={{font: `600 ${32 * s.u}px/1.2 ${t.font}`, opacity: 0.6, marginBottom: 28 * s.u}}>{title}</div> : null}
      {items.map((it, i) => { const k = arrive(s.frame, it.at, s.fps); // the room is kept from the start, so nothing jumps
        return <div key={i} style={{display: 'flex', gap: 20 * s.u, alignItems: 'baseline', marginBottom: i < items.length - 1 ? 26 * s.u : 0, font: `600 ${42 * s.u}px/1.25 ${t.font}`, ...slide(s.frame < it.at ? 0 : k, 12 * s.u)}}>
          <span style={{color: t.ink, borderBottom: `${5 * s.u}px solid ${t.accent}`, fontVariantNumeric: 'tabular-nums', lineHeight: 1.05}}>{i + 1}</span><span>{it.text}</span></div>; })}
    </div>
  );
};

type Side = {title: string; points: string[]; good?: boolean};
export const Compare: React.FC<Span & {left: Side; right: Side; badge?: string}> = ({from, to, left, right}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  const card = (c: Side, i: number) => (
    <div style={{flex: 1, background: c.good ? t.paper : 'rgba(255,255,255,0.1)', color: c.good ? t.ink : '#fff', borderRadius: 18 * s.u, padding: `${54 * s.u}px ${52 * s.u}px`, ...slide(s.pop(i * 3), 16 * s.u)}}>
      <div style={{font: `700 ${60 * s.u}px/1.1 ${t.font}`, letterSpacing: -1.2 * s.u, marginBottom: 32 * s.u}}>{c.title}</div>
      {c.points.map((p, j) => <div key={j} style={{display: 'flex', gap: 16 * s.u, font: `500 ${38 * s.u}px/1.3 ${t.font}`, marginBottom: 16 * s.u}}><span style={{fontWeight: 700, color: c.good ? t.right : 'inherit', opacity: c.good ? 1 : 0.6}}>{c.good ? '✓' : '–'}</span><span>{p}</span></div>)}
    </div>);
  return (
    <AbsoluteFill style={{background: t.dark, opacity: s.pop() * s.out, justifyContent: 'center', padding: `0 ${(s.tall ? 70 : 120) * s.u}px`}}>
      <div style={{display: 'flex', flexDirection: s.tall ? 'column' : 'row', gap: 36 * s.u, alignItems: 'stretch'}}>{card(left, 0)}{card(right, 1)}</div>
    </AbsoluteFill>
  );
};

export const Callout: React.FC<Span & {x: number; y: number; r?: number; label: string; side?: 'left' | 'right'; hand?: boolean}> = ({from, to, x, y, r = 70, label, side = 'right'}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  const R = r * s.u, k = s.pop();
  return (
    <AbsoluteFill style={{opacity: k * s.out}}>
      <div style={{position: 'absolute', left: x - R, top: y - R, width: R * 2, height: R * 2, borderRadius: '50%', border: `${6 * s.u}px solid ${t.accent}`, boxSizing: 'border-box'}} />
      <div style={{position: 'absolute', top: y - 32 * s.u, ...(side === 'right' ? {left: x + R + 18 * s.u} : {right: s.W - (x - R - 18 * s.u)}), background: t.accent, color: on(t.accent), borderRadius: 10 * s.u, padding: `${12 * s.u}px ${20 * s.u}px`, font: `600 ${34 * s.u}px/1.2 ${t.font}`, whiteSpace: 'nowrap'}}>{label}</div>
    </AbsoluteFill>
  );
};

export const LowerThird: React.FC<Span & {name: string; role?: string}> = ({from, to, name, role}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  return (
    <div style={{position: 'absolute', left: 80 * s.u, bottom: s.tall ? s.H * 0.36 : 100 * s.u, background: t.paper, color: t.ink, borderRadius: 12 * s.u, padding: `${20 * s.u}px ${30 * s.u}px`, fontFamily: t.font, ...slide(s.pop() * s.out, 16 * s.u)}}>
      <div style={{font: `700 ${42 * s.u}px/1.1 ${t.font}`, letterSpacing: -0.6 * s.u}}>{name}</div>
      {role ? <div style={{font: `500 ${27 * s.u}px/1.25 ${t.font}`, opacity: 0.65, marginTop: 6 * s.u}}>{role}</div> : null}
    </div>
  );
};

export const Label: React.FC<Span & {text: string; corner?: 'tl' | 'tr'; size?: number}> = ({from, to, text, corner = 'tl', size = 44}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  return <div style={{position: 'absolute', [corner === 'tl' ? 'left' : 'right']: 50 * s.u, top: 50 * s.u, background: t.dark, color: '#fff', borderRadius: 10 * s.u, padding: `${13 * s.u}px ${22 * s.u}px`, font: `600 ${size * s.u}px/1.2 ${t.font}`, ...slide(s.pop() * s.out, -12 * s.u)}}>{text}</div>;
};

export const FastForward: React.FC<Span & {speed: number; label?: string}> = ({from, to, speed, label}) => {
  const s = useSpan({from, to}), t = useTheme();
  if (!s.on) return null;
  return <div style={{position: 'absolute', right: 50 * s.u, top: 50 * s.u, background: t.accent, color: on(t.accent), borderRadius: 10 * s.u, padding: `${13 * s.u}px ${22 * s.u}px`, font: `700 ${40 * s.u}px/1.2 ${t.font}`, opacity: s.pop() * s.out}}>{speed}× {label ?? 'faster'}</div>;
};

export const EndCard: React.FC<Span & {line: string; cta?: string; handle?: string; face?: string; logo?: string}> = ({from, to, line, cta, handle, face, logo}) => {
  const s = useSpan({from, to}), t = useTheme(), stage = useStage();
  if (!s.on) return null;
  const round: React.CSSProperties = {marginBottom: 40 * s.u, opacity: s.pop()};
  return (
    <AbsoluteFill style={{background: t.paper, color: t.ink, opacity: s.pop() * s.out, alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: `0 ${(s.tall ? 90 : 160) * s.u}px`, fontFamily: t.font}}>
      {logo ? <Img src={staticFile(logo)} style={{height: 110 * s.u, width: 'auto', ...round}} /> : face ? <Img src={staticFile(face)} style={{width: 180 * s.u, height: 180 * s.u, borderRadius: '50%', objectFit: 'cover', ...round}} /> : stage.live ? <LiveFace size={200 * s.u} ring={0} style={{...round, boxShadow: 'none'}} /> : null}
      <div style={{font: `700 ${(s.tall ? 76 : 84) * s.u}px/1.1 ${t.font}`, letterSpacing: -2 * s.u, ...slide(s.pop(1), 16 * s.u)}}>{line}</div>
      {cta ? <div style={{marginTop: 44 * s.u, background: t.accent, color: on(t.accent), borderRadius: 14 * s.u, padding: `${22 * s.u}px ${40 * s.u}px`, font: `700 ${40 * s.u}px/1.1 ${t.font}`, opacity: s.pop(3)}}>{cta}</div> : null}
      {handle ? <div style={{marginTop: 28 * s.u, font: `500 ${34 * s.u}px/1.2 ${t.font}`, opacity: 0.65 * s.pop(4)}}>{handle}</div> : null}
    </AbsoluteFill>
  );
};

/** The closing card of a video made with Starter: two seconds after the end card. */
export const MadeWith: React.FC<Span> = ({from, to}) => {
  const s = useSpan({from, to});
  if (!s.on) return null;
  return (
    <AbsoluteFill style={{background: '#14171C', color: '#fff', opacity: s.pop() * s.out, alignItems: 'center', justifyContent: 'center', textAlign: 'center', fontFamily: 'Inter, system-ui, sans-serif'}}>
      <div style={{fontSize: 34 * s.u, opacity: 0.65}}>Made with</div>
      <div style={{fontSize: 64 * s.u, fontWeight: 700, letterSpacing: -1.4 * s.u, marginTop: 12 * s.u}}>Creator Video Kit Starter</div>
      <div style={{fontSize: 34 * s.u, opacity: 0.65, marginTop: 18 * s.u}}>reesgargi.com/kit</div>
    </AbsoluteFill>
  );
};
