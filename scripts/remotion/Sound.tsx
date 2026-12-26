// Creator Video Kit: music and small sounds, kept under the voice.
//
//   <Bed src="music.mp3" under={0.07} open={0.32} lifts={[[0, 90], [1200, 1500]]} />
//   <Sfx src="sfx/whoosh.wav" at={300} />
//
// The bed plays quietly under talking (`under`) and comes up (`open`) in the stretches you list: a chapter card,
// a fast-forward, the end card. It never jumps: every change takes about half a second.
// `node kit/sfx.mjs` puts the channel's twelve sounds into public/sfx (its own ones, or the kit's plain ones), so a video
// is never silent under its motion even when the user has no sound library. One sound per event, quiet: -18 dB or lower.
import React from 'react';
import {Audio, Sequence, interpolate, staticFile, useVideoConfig} from 'remotion';

export const Bed: React.FC<{src: string; under?: number; open?: number; lifts?: [number, number][]; fade?: number; from?: number; to?: number; loop?: boolean}> =
  ({src, under = 0.07, open = 0.3, lifts = [], fade = 0.5, from = 0, to, loop = true}) => {
    const {fps, durationInFrames} = useVideoConfig();
    const end = to ?? durationInFrames, ramp = Math.max(2, Math.round(fade * fps));
    const level = (f: number) => {
      const g = f + from; let v = under;
      for (const [a, b] of lifts) v = Math.max(v, under + (open - under) * Math.min(interpolate(g, [a - ramp, a], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), interpolate(g, [b, b + ramp], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'})));
      return v * Math.min(interpolate(g, [from, from + ramp * 2], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}), interpolate(g, [end - ramp * 3, end], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
    };
    return <Sequence from={from} durationInFrames={Math.max(1, end - from)} layout="none"><Audio src={staticFile(src)} volume={level} loop={loop} /></Sequence>;
  };

export const Sfx: React.FC<{src: string; at: number; volume?: number}> = ({src, at, volume = 0.5}) =>
  <Sequence from={Math.max(0, at)} layout="none"><Audio src={staticFile(src)} volume={volume} /></Sequence>;
