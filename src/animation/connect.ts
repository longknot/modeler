import { fail } from '../evaluator/errors.js';
import type { Frame, Vec3 } from '../ir/index.js';
import { addScaled, cross, dot, subtract } from '../math/vectors.js';

/** Ordered, open guide. Return the winning segment and its fractional parameter. */
export function firstIntersection(
  center: Vec3,
  guide: readonly Frame[],
  radius: number,
  name: string,
) {
  const invalid = () => fail('EVAL-E008', 'Nonfinite connection geometry', name);
  if (!center.every(Number.isFinite) || !Number.isFinite(radius) || radius < 0) invalid();
  for (let i = 0; i < guide.length; i++) {
    const a = guide[i];
    if (!a) continue;
    const offset = subtract(a.position, center);
    const distance = Math.hypot(...offset);
    if (!Number.isFinite(distance)) invalid();
    const tolerance = 32 * Number.EPSILON * Math.max(distance, radius);
    if (Math.abs(distance - radius) <= tolerance) return { a, b: a, fraction: 0 };
    const b = guide[i + 1];
    if (!b) break;
    const step = subtract(b.position, a.position);
    const span = Math.hypot(...step);
    if (!Number.isFinite(span)) invalid();
    if (span === 0) continue;
    const direction: Vec3 = [step[0] / span, step[1] / span, step[2] / span];
    const along = -dot(offset, direction);
    const perpendicular = Math.hypot(...addScaled(offset, direction, along));
    if (!Number.isFinite(perpendicular)) invalid();
    if (perpendicular > radius + tolerance) continue;
    // Project onto the supporting line, then visit the near and far chord
    // ends in traversal order. Both segment endpoints can be outside.
    // Do not amplify roundoff at a tangent into two different roots.
    const ratio =
      radius === 0 || Math.abs(radius - perpendicular) <= 32 * Number.EPSILON * radius
        ? 1
        : Math.min(1, perpendicular / radius);
    const halfChord = radius * Math.sqrt((1 - ratio) * (1 + ratio));
    for (const hit of [along - halfChord, along + halfChord]) {
      if (hit < -tolerance || hit > span + tolerance) continue;
      return { a, b, fraction: Math.min(1, Math.max(0, hit / span)) };
    }
  }
  fail('ANIM-E008', `No intersection with guide "${name}" at distance ${radius}`, name);
}

/** Nearest point on the open guide. Keep the earlier pose on distance ties. */
export function closestPoint(center: Vec3, guide: readonly Frame[], name: string) {
  const first = guide[0];
  if (!first) fail('ANIM-E008', `Cannot project onto empty guide "${name}"`, name);
  const invalid = () => fail('EVAL-E008', 'Nonfinite projection geometry', name);
  let best = { a: first, b: first, fraction: 0 };
  let distance = Math.hypot(...subtract(center, first.position));
  if (!Number.isFinite(distance)) invalid();

  for (let i = 1; i < guide.length; i++) {
    const a = guide[i - 1];
    const b = guide[i];
    if (!a || !b) continue;
    const step = subtract(b.position, a.position);
    const span = Math.hypot(...step);
    if (!Number.isFinite(span)) invalid();
    // The preceding segment (or initial key) already covered a stationary point.
    if (span === 0) continue;
    // Scale by a power of two to avoid squaring extreme lengths without
    // rounding each component independently (which can break collinearity).
    const power = 2 ** Math.ceil(Math.log2(span));
    const divisor = Number.isFinite(power) ? power : span;
    const direction: Vec3 = [step[0] / divisor, step[1] / divisor, step[2] / divisor];
    const offset = subtract(center, a.position);
    const along = dot(offset, direction);
    const extent = dot(step, direction);
    if (!Number.isFinite(along) || !Number.isFinite(extent)) invalid();
    const fraction = Math.max(0, Math.min(1, along / extent));
    // For interior hits, measure perpendicular distance directly. Reconstructing
    // a point from a rounded fraction can make an exact crossing lose a tie.
    const candidate =
      fraction === 0
        ? Math.hypot(...offset)
        : fraction === 1
          ? Math.hypot(...subtract(center, b.position))
          : Math.hypot(...cross(offset, direction)) / Math.hypot(...direction);
    if (!Number.isFinite(candidate)) invalid();
    // Compare segment minima only. The first key is a fallback for a
    // singleton or a stationary first segment, not a competing candidate.
    if (i === 1 || distance - candidate > 16 * Number.EPSILON * distance) {
      best = { a, b, fraction };
      distance = candidate;
    }
  }
  return best;
}
