import { fail } from '../evaluator/errors.js';
import type { Frame, Quat } from '../ir/index.js';
import { normalizeQuat } from '../math/quaternions.js';
import { lerp, lerpVec4 } from '../math/vectors.js';

export type TrackBuilder = { frames: Frame[]; rate: number };

type Key = Frame & { time: number };

function checked(frame: Frame): Frame {
  if (
    !frame.position.every(Number.isFinite) ||
    !frame.color.every(Number.isFinite) ||
    !frame.weight.every(Number.isFinite) ||
    !Number.isFinite(frame.scale)
  )
    fail('EVAL-E008', 'Non-finite spline pose');
  return frame;
}

function unit(q: Quat): Quat {
  return normalizeQuat(q) ?? fail('ANIM-E004', 'Invalid spline orientation');
}

function between(
  a: Key,
  b: Key,
  previous: Key | undefined,
  next: Key | undefined,
  time: number,
): Frame {
  const h = b.time - a.time;
  const u = (time - a.time) / h;
  const blend = u * u * (3 - 2 * u);
  // Fold the interval duration into the tangent weights to avoid tiny time divisors.
  const left = previous ? u * (1 - u) ** 2 * (h / (b.time - previous.time)) : 0;
  const right = next ? -u * u * (1 - u) * (h / (next.time - a.time)) : 0;
  function component(channel: 'position' | 'orientation', i: number) {
    const x = a[channel][i] ?? 0;
    const y = b[channel][i] ?? 0;
    return (
      (1 - blend) * x +
      blend * y +
      left * (y - (previous?.[channel][i] ?? y)) +
      right * ((next?.[channel][i] ?? x) - x)
    );
  }
  return checked({
    position: [component('position', 0), component('position', 1), component('position', 2)],
    orientation: unit([
      component('orientation', 0),
      component('orientation', 1),
      component('orientation', 2),
      component('orientation', 3),
    ]),
    scale: lerp(a.scale, b.scale, u),
    color: lerpVec4(a.color, b.color, u),
    weight: lerpVec4(a.weight, b.weight, u),
  });
}

/** Bake once during collection. Playback and retention consume ordinary uniform tracks. */
export function appendSpline(
  track: TrackBuilder,
  times: readonly number[],
  maxiter: number,
  pose: (index: number) => Frame,
): void {
  const end = times.at(-1) ?? 0;
  const product = end * track.rate;
  const nearest = Math.round(product);
  const intervals = Math.max(
    1,
    nearest > 0 && Math.abs(product - nearest) <= 8 * Number.EPSILON * nearest
      ? nearest
      : Math.ceil(product),
  );
  if (
    !Number.isSafeInteger(intervals) ||
    intervals + 1 > Math.min(1_000_000, maxiter - track.frames.length)
  )
    fail('EVAL-E011', 'Spline sample count exceeds track budget');
  const keys: Key[] = [];
  for (const [index, time] of times.entries()) {
    const frame = checked(pose(index));
    let orientation = unit(frame.orientation);
    const last = keys.at(-1);
    if (last && orientation.reduce((sum, v, i) => sum + v * (last.orientation[i] ?? 0), 0) < 0) {
      const [x, y, z, w] = orientation;
      orientation = [-x, -y, -z, -w];
    }
    keys.push({ ...frame, orientation, time });
  }
  let j = 0;
  for (let i = 0; i <= intervals; i++) {
    const time = i === intervals ? end : Math.min(i / track.rate, end);
    while (j + 2 < keys.length && time > (keys[j + 1]?.time ?? end)) j++;
    const a = keys[j];
    const b = keys[j + 1];
    if (!a || !b) fail('EVAL-E008', 'Missing spline controls');
    if (time === a.time || time === b.time) {
      const { time: _, ...frame } = time === a.time ? a : b;
      track.frames.push(frame);
    } else track.frames.push(between(a, b, keys[j - 1], keys[j + 2], time));
  }
}
