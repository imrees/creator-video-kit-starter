// Creator Video Kit Starter: how things move. Copy this folder into the project's src/kit and import from it.
// The plain way: things fade and slide in, stay where they are, and leave a little faster than they came.
import {Easing, interpolate} from 'remotion';

export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);
export const easeIn = Easing.bezier(0.5, 0, 0.9, 0.4);

/** A value that goes from a to b between two frames, eased, and stays put outside them. */
export const tween = (frame: number, from: number, to: number, a: number, b: number, ease = easeInOut) =>
  interpolate(frame, [from, Math.max(from + 1, to)], [a, b], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: ease});

/** 0 to 1 for things that arrive, in about a third of a second. */
export const arrive = (frame: number, at: number, fps: number, seconds = 0.5) => tween(frame, at, at + Math.round(seconds * 0.7 * fps), 0, 1, easeOut);

/** 1 to 0 for things that leave. */
export const leave = (frame: number, at: number, fps: number, seconds = 0.3) => tween(frame, at, at + Math.round(seconds * fps), 1, 0, easeIn);

/** Visible between two frames. */
export const present = (frame: number, from: number, to: number, fps: number) => Math.min(arrive(frame, from, fps), frame >= to ? leave(frame, to, fps) : 1);

/** Held things stand still in this set. The function is here because the parts multiply by it. */
export const drift = (_frame: number, _fps: number, _amount = 0, _seconds = 9) => 1;

/** Start times for things that belong together: each one a few frames after the one before. */
export const stagger = (start: number, index: number, frames = 3) => start + index * frames;
