// Creator Video Kit: a pointer that moves like a hand moves one. It travels on a shallow arc, never a straight
// line, eases out of each stop and into the next, and presses on a click (a short dip, with a ring).
// Place it inside <Camera>; stops are in page pixels (use centre(box) from shots.json).
//
//   <Cursor stops={[{f: 30, x: 900, y: 700}, {f: 80, x: 302, y: 608, click: true}, {f: 150, x: 700, y: 400}]} />
//
// Each stop says where the pointer is at frame f. It leaves a stop late and arrives on time,
// so it rests on things instead of sliding over them.
import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {useCamera} from './Camera';
import {easeInOut, tween} from './motion';

export type Stop = {f: number; x: number; y: number; click?: boolean};

export const Cursor: React.FC<{stops: Stop[]; size?: number; bend?: number; color?: string}> = ({stops, size = 46, bend = 0.15, color = '#FF8A1F'}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {scale} = useCamera();
  const s = [...stops].sort((a, b) => a.f - b.f);
  if (!s.length || frame < s[0].f - Math.round(fps * 0.3)) return null;
  let i = 0;
  while (i < s.length - 1 && frame >= s[i + 1].f) i++;
  const a = s[i], b = s[Math.min(i + 1, s.length - 1)];
  let x = a.x, y = a.y;
  if (a !== b) {
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    const travel = Math.min(b.f - a.f - Math.min(8, Math.floor((b.f - a.f) / 3)), Math.round(fps * (0.45 + dist / 2600)));
    const t = tween(frame, b.f - travel, b.f, 0, 1, easeInOut);
    // A quadratic curve whose middle is pushed sideways by `bend` of the distance, bowing upward.
    let px = -(b.y - a.y) * bend, py = (b.x - a.x) * bend;
    if (py > 0) { px = -px; py = -py; }
    const mx = (a.x + b.x) / 2 + px, my = (a.y + b.y) / 2 + py;
    x = (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * mx + t * t * b.x;
    y = (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * my + t * t * b.y;
  }
  const appear = tween(frame, s[0].f - Math.round(fps * 0.3), s[0].f, 0, 1);
  const last = [...s].reverse().find((p) => p.click && frame >= p.f);
  const since = last ? frame - last.f : 999;
  const dip = since <= 4 ? tween(since, 0, 4, 1, 0.84) : tween(since, 4, 9, 0.84, 1);
  const ring = since < 22 ? since / 22 : 1;
  return (
    <div style={{position: 'absolute', left: x, top: y, width: 0, height: 0, opacity: appear, transform: `scale(${1 / scale})`, transformOrigin: '0 0'}}>
      {since < 22 ? <div style={{position: 'absolute', left: -40, top: -40, width: 80, height: 80, borderRadius: '50%', border: `3px solid ${color}`, opacity: 1 - ring, transform: `scale(${0.3 + ring * 0.9})`}} /> : null}
      <svg width={size} height={size * 1.25} viewBox="0 0 24 30" style={{position: 'absolute', left: -3, top: -2, transform: `scale(${dip})`, transformOrigin: '3px 2px', filter: 'drop-shadow(0 3px 5px rgba(0,0,0,.45))'}}>
        <path d="M3 2 L3 23 L8.6 18 L12.4 27 L16 25.4 L12.3 16.6 L20 16.4 Z" fill="#fff" stroke="#111" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    </div>
  );
};
