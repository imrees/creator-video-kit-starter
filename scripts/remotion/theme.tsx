// Creator Video Kit: the one place the look of a video is decided. Every kit part reads it, so a change here
// changes the whole video. Fill it from the creator profile; never invent a brand colour and call it theirs.
//
//   <KitTheme value={{accent: '#7C5CFF', font: 'Sora, sans-serif'}}> ...the whole video... </KitTheme>
//
// Fonts are named here and loaded once in Root.tsx (for example with @remotion/google-fonts), before the first frame.
import React, {createContext, useContext} from 'react';

export type Theme = {
  accent: string;   // the one colour that means "look here"
  second: string;   // the other person's colour on a call: their captions, their name tag
  right: string;    // correct, done, yes
  wrong: string;    // a mistake, no
  ink: string;      // text on light
  paper: string;    // light cards
  dark: string;     // the stage behind everything, and dark cards
  font: string;     // captions, cards, labels
  script: string;   // the handwritten accent, used two or three times a video
  radius: number;   // corner of a card, in pixels at 1080p
};
export const defaults: Theme = {accent: '#FF8A1F', second: '#4DA3FF', right: '#2FBF71', wrong: '#E5484D', ink: '#14171C', paper: '#F7F3EC', dark: '#0C0E12', font: 'Inter, system-ui, sans-serif', script: 'Caveat, "Segoe Script", cursive', radius: 30};

/** A whole look from one brand colour: the paper and the dark take its hue, so the video looks like the brand and not like
 *  the kit.  <KitTheme value={fromBrand('#E4572E', {font: 'Nunito, sans-serif'})}>  Colours the user gave by name win. */
export const fromBrand = (accent: string, more: Partial<Theme> = {}): Partial<Theme> => {
  const m = /^#?([0-9a-f]{6})$/i.exec(accent); if (!m) return {accent, ...more};
  const c = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  const mix = (to: number, k: number) => '#' + c.map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, '0')).join('');
  return {accent: '#' + m[1], paper: mix(255, 0.88), dark: mix(0, 0.72), ink: mix(0, 0.85), ...more};
};

const Ctx = createContext<Theme>(defaults);
export const useTheme = () => useContext(Ctx);
export const KitTheme: React.FC<{value?: Partial<Theme>; children: React.ReactNode}> = ({value, children}) => <Ctx.Provider value={{...defaults, ...value}}>{children}</Ctx.Provider>;

/** Pixels that keep their size on any canvas: written for a 1080-high 16:9 frame, scaled to the real one. */
export const px = (n: number, height: number, width?: number) => n * (width && width < height ? width / 1080 : height / 1080);
