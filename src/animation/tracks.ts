import { fail } from '../evaluator/errors.js';
import type { Frame, Quat, Vec4 } from '../ir/index.js';
import { normalizeQuat, rotateVector, rotationSpeedBound, slerpQuat } from '../math/quaternions.js';
import { lerp, lerpVec3, lerpVec4 } from '../math/vectors.js';

export interface Track {
  /** For timed inverse attachments keep the original keys until after interpolation. */
  readonly inverse?: boolean;
  readonly frames: readonly Frame[];
  readonly rate: number;
}

export function sampleTrack(track: Track, t: number): Frame | null {
  const frame = sampleForward(track, t);
  return frame && track.inverse ? inverseFrame(frame) : frame;
}

function reciprocal(scale: number): number {
  const result = 1 / scale;
  if (!Number.isFinite(result) || result === 0)
    fail('ANIM-E007', 'Cannot invert a track with singular or non-finite scale');
  return result;
}

/** Timed tracks visit the intervals too. Indexed consumption only visits individual keys. */
export function inverseAttachment(track: Track): Track {
  let previous: number | undefined;
  for (const frame of track.frames) {
    reciprocal(frame.scale);
    if (previous !== undefined && Math.sign(previous) !== Math.sign(frame.scale))
      fail('ANIM-E007', 'Cannot invert a track whose scale crosses zero');
    previous = frame.scale;
  }
  return { ...track, inverse: true };
}

function negate([a, b, c, d]: Vec4): Vec4 {
  return [-a, -b, -c, -d];
}

export function inverseFrame(frame: Frame): Frame {
  const scale = reciprocal(frame.scale);
  const q = normalizeQuat(frame.orientation);
  if (!q) fail('ANIM-E004', 'Invalid inverse track orientation');
  const orientation: Quat = [-q[0], -q[1], -q[2], q[3]];
  const [x, y, z] = rotateVector(orientation, frame.position);
  const result: Frame = {
    orientation,
    scale,
    position: [-x * scale, -y * scale, -z * scale],
    color: negate(frame.color),
    weight: negate(frame.weight),
  };
  if (
    !result.position.every(Number.isFinite) ||
    !result.color.every(Number.isFinite) ||
    !result.weight.every(Number.isFinite)
  )
    fail('ANIM-E007', 'Non-finite inverse track frame');
  return result;
}

function sampleForward(track: Track, t: number): Frame | null {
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
