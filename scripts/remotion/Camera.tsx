// Creator Video Kit: a camera over a tall, sharp picture of a web page (a "shot" from capture.mjs).
// The page does not scroll; the camera travels. Zooms stay sharp because the picture is 2 or 3 times screen size.
//
//   const hero = shots.find((s) => s.name === 'hero');
//   <Camera shot={hero} keys={[{f: 0, x: 720, y: 450, zoom: 1}, {f: 90, x: 480, y: 300, zoom: 1.6}]}>
//     <Highlight box={hero.targets[1]} from={100} to={170} />      a button or a card: an outline around it
//     <Marker box={hero.targets[0]} from={60} to={150} />          words in a sentence: a marker pen over each line
//     <Cursor stops={[{f: 60, x: 900, y: 700}, {f: 110, x: 300, y: 608, click: true}]} />
//   </Camera>
//
// Keys say: at frame f, put the point (x, y) of the page in the middle of the frame, at this zoom
// (1 = the page's width fills the frame). Children are placed in page pixels and travel with the page.
import React, {createContext, useContext} from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {arrive, drift, easeInOut, leave, tween} from './motion';

export type Shot = {name: string; file: string; width: number; height: number; scale?: number; targets?: Box[]};
export type Box = {text?: string; x: number; y: number; w: number; h: number; lines?: {x: number; y: number; w: number; h: number}[]; kind?: 'text' | 'control'};
export type Key = {f: number; x: number; y: number; zoom: number};

const Ctx = createContext({scale: 1});
/** How much the page is enlarged right now. Divide by it to keep something the same size on screen. */
export const useCamera = () => useContext(Ctx);

/** The middle of a box from shots.json, for camera keys and pointer stops. */
export const centre = (b: Box) => ({x: b.x + b.w / 2, y: b.y + b.h / 2});

export const Camera: React.FC<{shot: Shot; keys: Key[]; background?: string; children?: React.ReactNode}> = ({shot, keys, background = '#0b0d10', children}) => {
  const frame = useCurrentFrame();
  const {width, height, fps} = useVideoConfig();
  const ks = [...keys].sort((a, b) => a.f - b.f);
  let i = 0;
  while (i < ks.length - 2 && frame >= ks[i + 1].f) i++;
  const a = ks[i], b = ks[Math.min(i + 1, ks.length - 1)];
  const v = (k: 'x' | 'y' | 'zoom') => (a === b ? a[k] : tween(frame, a.f, b.f, a[k], b[k], easeInOut));
  const zoom = v('zoom') * drift(frame, fps, 0.006);
  const scale = (width / shot.width) * zoom;
  // Keep the frame inside the picture where the picture is big enough to fill it.
  const hold = (p: number, size: number, view: number) => (size * scale <= view ? size / 2 : Math.max(view / 2 / scale, Math.min(size - view / 2 / scale, p)));
  const x = hold(v('x'), shot.width, width), y = hold(v('y'), shot.height, height);
  return (
    <AbsoluteFill style={{background, overflow: 'hidden'}}>
      <div style={{position: 'absolute', left: 0, top: 0, width: shot.width, height: shot.height, transformOrigin: '0 0',
        transform: `translate(${width / 2 - x * scale}px, ${height / 2 - y * scale}px) scale(${scale})`, willChange: 'transform'}}>
        <Img src={staticFile(shot.file)} style={{position: 'absolute', left: 0, top: 0, width: shot.width, height: shot.height}} />
        <Ctx.Provider value={{scale}}>{children}</Ctx.Provider>
      </div>
    </AbsoluteFill>
  );
};

/** A rounded outline around something on the page, drawn in and held. */
export const Highlight: React.FC<{box: Box; from: number; to: number; color?: string; pad?: number; radius?: number; label?: string}> = ({box, from, to, color = '#FF8A1F', pad = 10, radius = 14, label}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {scale} = useCamera();
  if (frame < from || frame > to + fps) return null;
  const inn = arrive(frame, from, fps, 0.45), out = frame >= to ? leave(frame, to, fps, 0.25) : 1;
  const line = 3 / scale;
  return (
    <div style={{position: 'absolute', left: box.x - pad, top: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2, borderRadius: radius,
      border: `${line}px solid ${color}`, boxShadow: `0 0 ${18 / scale}px ${color}88, inset 0 0 ${10 / scale}px ${color}33`,
      opacity: Math.min(1, inn) * out, transform: `scale(${1.08 - 0.08 * inn})`}}>
      {label ? <div style={{position: 'absolute', left: 0, bottom: '100%', marginBottom: 8 / scale, transformOrigin: '0 100%', transform: `scale(${1 / scale})`,
        background: color, color: '#111', font: '700 22px/1 system-ui, sans-serif', padding: '8px 12px', borderRadius: 8, whiteSpace: 'nowrap'}}>{label}</div> : null}
    </div>
  );
};

/** A marker pen over words on the page. It follows the words line by line (capture.mjs measures each line), so a
 *  phrase that wraps is marked on both lines and nothing else is. Use it for text; use Highlight for buttons and cards. */
export const Marker: React.FC<{box: Box; from: number; to: number; color?: string; perLine?: number}> = ({box, from, to, color = '#FF8A1F', perLine = 9}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  if (frame < from || frame > to + fps) return null;
  const lines = box.lines?.length ? box.lines : [{x: box.x, y: box.y, w: box.w, h: box.h}];
  const out = frame >= to ? leave(frame, to, fps, 0.25) : 1;
  return <>{lines.map((l, i) => {
    const sweep = tween(frame, from + i * perLine, from + (i + 1) * perLine + 4, 0, 1, easeInOut);
    return <div key={i} style={{position: 'absolute', left: l.x - l.h * 0.12, top: l.y + l.h * 0.08, width: (l.w + l.h * 0.24) * sweep, height: l.h * 0.92, borderRadius: l.h * 0.22,
      background: color, opacity: 0.38 * out, mixBlendMode: 'multiply', transform: `rotate(${i % 2 ? 0.25 : -0.3}deg)`}} />;
  })}</>;
};

/** The moment a button is pressed: a short dip of shade over it. Use at the frame of the pointer's click. */
export const Press: React.FC<{box: Box; at: number; radius?: number}> = ({box, at, radius = 12}) => {
  const frame = useCurrentFrame();
  if (frame < at || frame > at + 10) return null;
  const k = frame - at <= 4 ? tween(frame, at, at + 4, 0, 1) : tween(frame, at + 4, at + 10, 1, 0);
  return <div style={{position: 'absolute', left: box.x, top: box.y, width: box.w, height: box.h, borderRadius: radius, background: `rgba(0,0,0,${0.16 * k})`, transform: `scale(${1 - 0.04 * k})`}} />;
};
