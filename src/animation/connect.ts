import { fail } from '../evaluator/errors.js';
import type { Frame, Vec3 } from '../ir/index.js';
import { addScaled, dot, subtract } from '../math/vectors.js';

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
