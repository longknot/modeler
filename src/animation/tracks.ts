import { fail } from '../evaluator/errors.js';
import type { Frame } from '../ir/index.js';
import { normalizeQuat, rotationSpeedBound, slerpQuat } from '../math/quaternions.js';
import { lerp, lerpVec3, lerpVec4 } from '../math/vectors.js';

export interface Track {
  readonly frames: readonly Frame[];
  readonly rate: number;
}

export function sampleTrack(track: Track, t: number): Frame | null {
  const frames = track.frames;
  if (frames.length === 0) return null;
  if (frames.length === 1 || t <= 0) return normalizedFrame(frames[0]);
  const position = t * track.rate;
  const last = frames.length - 1;
  if (position >= last) return normalizedFrame(frames[last]);
  const index = Math.floor(position);
  const left = frames[index];
  const right = frames[index + 1];
  if (left === undefined || right === undefined) return normalizedFrame(left ?? right);
  return interpolateFrame(left, right, position - index);
}

export function trackVaries(track: Track): boolean {
  const first = track.frames[0];
  if (first === undefined) return false;
  return track.frames.some(
    (frame) =>
      !Object.is(frame.scale, first.scale) ||
      (['position', 'orientation', 'color', 'weight'] as const).some((key) =>
        frame[key].some((v, i) => !Object.is(v, first[key][i])),
      ),
  );
}

function normalizedFrame(frame: Frame | undefined): Frame | null {
  if (frame === undefined) return null;
  const orientation = normalizeQuat(frame.orientation);
  if (!orientation) fail('ANIM-E004', 'Invalid track orientation');
  return { ...frame, orientation };
}

export function interpolateFrame(left: Frame, right: Frame, fraction: number): Frame {
  const orientation = slerpQuat(left.orientation, right.orientation, fraction);
  if (!orientation) fail('ANIM-E004', 'Invalid track orientation');
  return {
    position: lerpVec3(left.position, right.position, fraction),
    orientation,
    scale: lerp(left.scale, right.scale, fraction),
    color: lerpVec4(left.color, right.color, fraction),
    weight: lerpVec4(left.weight, right.weight, fraction),
  };
}

/** Uses original track keys even when a camera proof subdivides an interval. */
export function angularSpeedBound(track: Track, t: number): number {
  if (track.frames.length < 2 || t < 0 || t >= (track.frames.length - 1) / track.rate) return 0;
  const index = Math.floor(t * track.rate);
  const a = track.frames[index];
  const b = track.frames[index + 1];
  if (!a || !b) return Number.POSITIVE_INFINITY;
  return (
    (rotationSpeedBound(a.orientation, b.orientation) ?? Number.POSITIVE_INFINITY) * track.rate
  );
}
