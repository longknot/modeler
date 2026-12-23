import { fail } from '../evaluator/errors.js';
import type { Frame } from '../ir/index.js';
import { validIntervals } from '../ir/intervals.js';
import { subtract } from '../math/vectors.js';
import { type Track, interpolateFrame, resolvedKeys } from './tracks.js';

function checked(frame: Frame): Frame {
  if (
    !frame.position.every(Number.isFinite) ||
    !frame.color.every(Number.isFinite) ||
    !frame.weight.every(Number.isFinite) ||
    !Number.isFinite(frame.scale)
  )
    fail('EVAL-E008', 'Nonfinite resampled pose');
  return frame;
}

function distance(a: Frame, b: Frame): number {
  return Math.hypot(...subtract(a.position, b.position));
}

/** Read the source polyline once, then walk its nonzero spans in order. */
export function resampleTrack(source: Track, intervals: number, maxiter: number): Track {
  if (!validIntervals(intervals) || intervals + 1 > Math.min(maxiter, 1_000_000))
    fail('EVAL-E011', 'Resampling exceeds track budget');

  const keys = resolvedKeys(source);
  const timing = { rate: source.rate, ...(source.cyclic && { cyclic: source.cyclic }) };
  const first = keys[0];
  const last = keys.at(-1);
  if (!first || !last) return { ...timing, frames: [] };

  // Each span retains its own start pose. A pause can change orientation
  // or attributes even though it contributes no arc length.
  const spans: { a: Frame; b: Frame; start: number; end: number }[] = [];
  let length = 0;
  let previous = checked(first);
  for (const key of keys) {
    const end = length + distance(previous, checked(key));
    if (!Number.isFinite(end)) fail('EVAL-E008', 'Nonfinite resampling length');
    if (end > length) spans.push({ a: previous, b: key, start: length, end });
    previous = key;
    length = end;
  }
  if (length === 0) return { ...timing, frames: [first] };

  const frames = [first];
  let index = 0;
  for (let i = 1; i < intervals; i++) {
    const target = length * (i / intervals);
    // Rounding just past a pause would pick the departing attributes.
    const tolerance = 4 * Number.EPSILON * target;
    let span = spans[index];
    while (span && target - span.end > tolerance) span = spans[++index];
    if (!span) fail('EVAL-E008', 'Missing resampling span');
    if (Math.abs(target - span.end) <= tolerance) {
      frames.push(span.b);
    } else {
      const fraction = (target - span.start) / (span.end - span.start);
      frames.push(checked(interpolateFrame(span.a, span.b, fraction)));
    }
  }
  frames.push(last);
  const closed = distance(first, last) <= 1e-10 * length;
  return { ...timing, frames, ...(closed && { omitClosingSite: true as const }) };
}
