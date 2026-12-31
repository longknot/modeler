import { fail } from '../evaluator/errors.js';
import type { Frame, Quat, TrackComponent, Vec4 } from '../ir/index.js';
import { normalizeQuat, rotateVector, rotationSpeedBound, slerpQuat } from '../math/quaternions.js';
import { lerp, lerpVec3, lerpVec4 } from '../math/vectors.js';
import { closestPoint, firstIntersection } from './connect.js';

export interface Connection {
  readonly name: string;
  readonly radius: number | undefined;
  readonly guide: readonly Frame[];
  readonly inputComponent?: TrackComponent;
  readonly invertInput: boolean;
}

/** Flattened invocation clock. Offsets are in seconds, independent of track rate. */
export interface SampleClock {
  readonly offset: number;
  readonly reverse: boolean;
}

export interface Track {
  /** Resampled loops retain the return key for time and guide reads only. */
  readonly omitClosingSite?: true;
  readonly cyclic?: true;
  readonly clock?: SampleClock;
  /** Applied after resolving any connections and before inversion. */
  readonly component?: TrackComponent;
  /** Keep original driver keys. Solving after interpolation preserves the constraint. */
  readonly connections?: readonly Connection[];
  /** For timed inverse attachments keep the original keys until after interpolation. */
  readonly inverse?: boolean;
  readonly frames: readonly Frame[];
  readonly rate: number;
}

export function sampleTrack(track: Track, t: number): Frame | null {
  const { clock } = track;
  const time = clock ? clock.offset + (clock.reverse ? -t : t) : t;
  if (!Number.isFinite(time)) fail('EVAL-E008', 'Nonfinite local time');
  const frame = sampleForward(track, time);
  return frame && resolvePose(track, frame);
}

export function indexedFrame(track: Track, index: number): Frame | null {
  if (track.omitClosingSite && index === track.frames.length - 1) return null;
  const key = track.frames[index];
  return key ? resolvePose(track, key) : null;
}

/** Complete polyline, including a closing key omitted by placement iterators. */
export function resolvedKeys(track: Track): readonly Frame[] {
  return track.connections || track.component || track.inverse
    ? track.frames.map((key) => resolvePose(track, key))
    : track.frames;
}

const identity: Frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [0, 0, 0, 0],
  weight: [0, 0, 0, 0],
};

function selectComponent(frame: Frame, component: TrackComponent): Frame {
  const key = component === 'rotation' ? 'orientation' : component;
  return { ...identity, [key]: frame[key] };
}

/** All possible outputs lie on the last guide, even if the driver keys
 * alone would miss a scale or attribute change between solutions. */
export function poseRange(track: Track): readonly Frame[] {
  const frames = track.connections?.at(-1)?.guide ?? track.frames;
  const component = track.component;
  return component ? frames.map((frame) => selectComponent(frame, component)) : frames;
}

function resolvePose(track: Track, input: Frame): Frame {
  let frame = track.connections ? followLinks(input, track.connections) : input;
  if (track.component) frame = selectComponent(frame, track.component);
  return track.inverse ? inverseFrame(frame) : frame;
}

function followLinks(input: Frame, links: readonly Connection[]): Frame {
  let frame = input;
  for (const link of links) {
    if (link.inputComponent) frame = selectComponent(frame, link.inputComponent);
    if (link.invertInput) frame = inverseFrame(frame);
    const { a, b, fraction } =
      link.radius === undefined
        ? closestPoint(frame.position, link.guide, link.name)
        : firstIntersection(frame.position, link.guide, link.radius, link.name);
    frame =
      fraction === 0
        ? normalizedFrame(a)
        : fraction === 1
          ? normalizedFrame(b)
          : interpolateFrame(a, b, fraction);
    validateTrackPose(frame, link.name);
  }
  return frame;
}

export function validateTrackPose(frame: Frame, name?: string) {
  if (
    !frame.position.every(Number.isFinite) ||
    !Number.isFinite(frame.scale) ||
    !frame.color.every(Number.isFinite) ||
    !frame.weight.every(Number.isFinite)
  )
    fail('EVAL-E008', 'Nonfinite connection pose', name);
}

function reciprocal(scale: number): number {
  const result = 1 / scale;
  if (!Number.isFinite(result) || result === 0)
    fail('ANIM-E007', 'Cannot invert a track with singular or non-finite scale');
  return result;
}

/** Timed tracks visit the intervals too. Indexed consumption only visits individual keys. */
export function inverseAttachment(track: Track): Track {
  validateScaleRange(poseRange(track));
  return { ...track, inverse: true };
}

export function validateLiveConnections(track: Track): void {
  if (!track.connections) return;
  let range = track.frames;
  for (const link of track.connections) {
    if (link.invertInput && (!link.inputComponent || link.inputComponent === 'scale'))
      validateScaleRange(range);
    range = link.guide;
  }
}

function validateScaleRange(frames: readonly Frame[]): void {
  let previous: number | undefined;
  for (const frame of frames) {
    reciprocal(frame.scale);
    if (previous !== undefined && Math.sign(previous) !== Math.sign(frame.scale))
      fail('ANIM-E007', 'Cannot invert a track whose scale crosses zero');
    previous = frame.scale;
  }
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
  if (frames.length === 1) return normalizedFrame(frames[0]);
  const last = frames.length - 1;
  let position = t * track.rate;
  if (track.cyclic) {
    if (!Number.isFinite(position)) fail('EVAL-E008', 'Nonfinite cyclic frame index');
    // Converting an integral offset to seconds and back can leave a value
    // just below the seam (e.g. 1 / 49 * 49), where the last key may differ.
    const tolerance = Math.min(1e-8, 4 * Number.EPSILON * Math.max(1, Math.abs(position)));
    position %= last;
    if (position < 0) position += last;
    if (position <= tolerance || last - position <= tolerance) return normalizedFrame(frames[0]);
  }
  if (position <= 0) return normalizedFrame(frames[0]);
  if (position >= last) return normalizedFrame(frames[last]);
  const index = Math.floor(position);
  const left = frames[index];
  const right = frames[index + 1];
  if (left === undefined || right === undefined) return normalizedFrame(left ?? right);
  return interpolateFrame(left, right, position - index);
}

export function trackVaries(track: Track): boolean {
  if (!track.connections) return framesVary(track.frames, track.component);
  if (!framesVary(track.frames)) return false;

  let range = track.frames;
  for (const link of track.connections) {
    // A link only reads its input position. The other selectors give it
    // a fixed origin, including when the selected pose is inverted.
    if (
      link.inputComponent &&
      (link.inputComponent !== 'position' || !framesVary(range, 'position'))
    )
      return false;
    range = link.guide;
  }
  return !track.component || framesVary(range, track.component);
}

function framesVary(frames: readonly Frame[], component?: TrackComponent): boolean {
  const first = frames[0];
  if (!first) return false;
  if (component === 'scale') return frames.some((frame) => !Object.is(frame.scale, first.scale));
  const keys = component
    ? [component === 'rotation' ? ('orientation' as const) : component]
    : (['position', 'orientation', 'color', 'weight'] as const);
  return frames.some(
    (frame) =>
      (!component && !Object.is(frame.scale, first.scale)) ||
      keys.some((key) => frame[key].some((v, i) => !Object.is(v, first[key][i]))),
  );
}

export function normalizedFrame(frame: Frame): Frame;
export function normalizedFrame(frame: Frame | undefined): Frame | null;
export function normalizedFrame(frame: Frame | undefined): Frame | null {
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
