// Creator Video Kit Starter: the thumbnail, as a still rendered from Remotion (1280x720), in one plain layout: the face or
// the screen on one side, two to five words on a flat colour on the other. Render it with
//   npx remotion still src/index.ts Thumbnail out/thumbnail.jpg --props='{...}' --jpeg-quality=92
// and look at it at phone size before showing it (ffmpeg -i out/thumbnail.jpg -vf scale=320:-1 out/thumb-phone.jpg).
//
// The title and the thumbnail never say the same thing; one face, with a real expression from the footage; no more than five
// words; nothing important in the bottom right corner, where YouTube puts the length; it must read at 320 pixels wide.
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {useTheme} from './theme';

export type ThumbProps = {picture: string; words: string; side?: 'left' | 'right'; focus?: {x: number; y: number}};
export const Thumbnail: React.FC<ThumbProps> = ({picture, words, side = 'right', focus = {x: 0.5, y: 0.4}}) => {
  const t = useTheme(), list = words.trim().split(/\s+/).slice(0, 5), long = Math.max(...list.map((w) => w.length)), size = Math.min(132, 560 / (long * 0.6), 600 / (list.length * 1.02));
  return (
    <AbsoluteFill style={{background: t.paper, flexDirection: side === 'right' ? 'row' : 'row-reverse'}}>
      <div style={{width: 640, height: 720, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: '0 50px', boxSizing: 'border-box', borderBottom: `22px solid ${t.accent}`, font: `800 ${size}px/1 ${t.font}`, letterSpacing: -3, color: t.ink}}>{list.map((w, i) => <div key={i}>{w}</div>)}</div>
      <div style={{width: 640, height: 720, overflow: 'hidden'}}><Img src={staticFile(picture)} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${focus.x * 100}% ${focus.y * 100}%`}} /></div>
    </AbsoluteFill>
  );
};
