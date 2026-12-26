// Creator Video Kit: a number that counts to its value and lands on the word that says it.
//
//   <CountUp to={1500} at={120} prefix="$" style={{fontSize: 120, fontWeight: 800}} />
//
// It takes about a second, fast at first and slow into the landing, and the digits do not jiggle sideways.
import React from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import {easeOut, tween} from './motion';

export const CountUp: React.FC<{to: number; from?: number; at: number; seconds?: number; decimals?: number; prefix?: string; suffix?: string; style?: React.CSSProperties}> =
  ({to, from = 0, at, seconds = 1, decimals = 0, prefix = '', suffix = '', style}) => {
    const frame = useCurrentFrame();
    const {fps} = useVideoConfig();
    const v = tween(frame, at, at + Math.round(seconds * fps), from, to, easeOut);
    const text = v.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});
    return <span style={{fontVariantNumeric: 'tabular-nums', ...style}}>{prefix}{text}{suffix}</span>;
  };
