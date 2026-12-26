// Creator Video Kit: captions that sit on their words and never on the thing being shown.
//
//   <Captions words={words} keys={['free', 'twenty']} />        words: [{t: 'three', s: 1.23}, ...] from sound.mjs words
//
// A few words at a time. Each word lights up as it is spoken; a key word takes the accent colour.
// Inside a <Stage> the captions place themselves: low on the frame when the face is full screen, at the foot of the
// face window in a split, and nowhere while the screen is alone (a caption over a screen hides what is being shown;
// pass inScreen to force a small one beside the face window), and nowhere during a full-screen card. While a KeyLine
// or a list is up, hide them yourself: hide={[[830, 930]]} (frames). Check them with `node kit/sound.mjs check`.
// On a call give each person their own <Captions>: `speaker="second"` puts the other person's in the theme's second colour.
import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {useStage} from './Stage';
import {arrive} from './motion';
import {useTheme} from './theme';

/** A word and the second it is spoken. Both shapes are read: {t, s} from a captions file, {w, s, e} from `sound.mjs words`. */
export type Word = {t?: string; w?: string; s: number; e?: number};
type W = {t: string; s: number; e?: number};

/** Break the words into lines a viewer can take in at a glance: at pauses, at full stops, and when a line is full. */
export const phrases = (input: Word[], maxWords = 5, maxChars = 28, pause = 0.45): W[][] => {
  const words: W[] = input.map((x) => ({t: String(x.t ?? x.w ?? '').trim(), s: x.s, e: x.e})).filter((x) => x.t);
  const out: W[][] = []; let line: W[] = [];
  const flush = () => { if (line.length) out.push(line); line = []; };
  words.forEach((w, i) => {
    const chars = line.reduce((n, x) => n + x.t.length + 1, 0) + w.t.length;
    if (line.length && (line.length >= maxWords || chars > maxChars || w.s - (words[i - 1].e ?? words[i - 1].s) > pause)) flush();
    line.push(w);
    if (/[.!?]$/.test(w.t)) flush();
  });
  flush(); return out;
};

/** The caption box is dark, so a dark brand colour is made lighter until it can be read there. Other forms than #rrggbb stay as they are. */
const readable = (hex: string) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) return hex;
  let c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  for (let n = 0; n < 12 && 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2] < 150; n++) c = c.map((v) => Math.round(v + (255 - v) * 0.12));
  return `rgb(${c.join(',')})`;
};

export const Captions: React.FC<{words: Word[]; keys?: string[]; size?: number; inScreen?: boolean; box?: {x: number; y: number; w: number}; linger?: number; maxWords?: number; hide?: [number, number][]; speaker?: 'second'}> =
  ({words, keys = [], size = 54, inScreen = false, box, linger = 0.6, maxWords = 5, hide = [], speaker}) => {
    const frame = useCurrentFrame();
    const {width: W, height: H, fps} = useVideoConfig();
    const theme = useTheme(), stage = useStage(), u = (W < H ? W : H) / 1080, t = frame / fps;
    // Where they sit is decided first: a narrow window (the face beside the screen) gets shorter lines, never smaller letters.
    let at = box, nowhere = false;
    if (!at) {
      const inStage = stage.face.w > 0;
      if (!inStage || stage.layout === 'face' || stage.layout === 'card') at = {x: W * 0.12, y: H * (W < H ? 0.68 : 0.8), w: W * 0.76};
      else if (stage.layout === 'split') at = {x: stage.face.x + 14 * u, y: stage.face.y + stage.face.h - 150 * u, w: stage.face.w - 28 * u};
      else if (inScreen) at = {x: stage.face.x - 560 * u, y: stage.face.y + stage.face.h - 110 * u, w: 540 * u};
      else nowhere = true;
    }
    const fit = at ? Math.min(28, Math.max(9, Math.floor(at.w / (size * u * 0.62) / 2) * 2)) : 28;
    const lines = React.useMemo(() => phrases(words, maxWords, fit), [words, maxWords, fit]);
    const li = lines.findIndex((l, i) => t >= l[0].s - 0.04 && t < (lines[i + 1]?.[0].s ?? Infinity) - 0.04);
    if (li < 0 || hide.some(([a, b]) => frame >= a && frame <= b)) return null;
    if (!box && stage.face.w > 0 && stage.layout === 'card') return null;
    const line = lines[li], last = line[line.length - 1], end = (last.e ?? last.s + 0.35) + linger;
    if (t > end) return null;
    if (nowhere || !at) return null;
    const chars = line.reduce((n, x) => n + x.t.length + 1, 0), calm = !!stage.deep; // a deep moment: smaller, no glow
    const font = Math.min(size * u * (calm ? 0.86 : 1), (at.w / Math.max(8, chars + 1.5)) * 1.6), inn = arrive(frame, Math.round((line[0].s - 0.04) * fps), fps, 0.3);
    const hot = readable(speaker === 'second' ? theme.second : theme.accent);
    const isKey = (w: string) => keys.some((k) => w.toLowerCase().replace(/[^a-z0-9']/g, '') === k.toLowerCase());
    return (
      <div style={{position: 'absolute', left: at.x, top: at.y, width: at.w, display: 'flex', justifyContent: 'center', transform: `translateY(${(1 - inn) * 14 * u}px)`, opacity: Math.min(1, inn * 1.4)}}>
        <div style={{background: 'rgba(10,12,16,0.72)', borderRadius: font * 0.42, padding: `${font * 0.3}px ${font * 0.4}px`, font: `700 ${font}px/1.18 ${theme.font}`, color: '#fff', borderBottom: speaker === 'second' ? `${4 * u}px solid ${theme.second}` : undefined, textAlign: 'center', whiteSpace: 'nowrap', letterSpacing: -0.4 * u, boxShadow: `0 ${6 * u}px ${24 * u}px rgba(0,0,0,0.35)`}}>
          {line.map((w, k) => {
            const said = t >= w.s, key = isKey(w.t) && !calm;
            return <span key={k} style={{display: 'inline-block', marginRight: k < line.length - 1 ? font * 0.26 : 0, opacity: said ? 1 : 0.38, color: said && key ? hot : '#fff',
              }}>{w.t}</span>;
          })}
        </div>
      </div>
    );
  };
