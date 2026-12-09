import type { MutableFrame } from '../evaluator/frame.js';
import { compoundProfile } from '../geometry/compound-profile.js';
import type { LineProfilePoint } from '../ir/index.js';
import { normalizeQuat, rotateVector } from '../math/quaternions.js';
import type { FontResource } from './types.js';
export function glyphProfilePoints(
  font: FontResource,
  inputText: string,
  tolerance: number,
  frame: MutableFrame,
) {
  const text = inputText.normalize('NFC');
  if (
    Array.from(text).length > 128 ||
    Array.from(text).some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
  )
    throw Error('Glyph text limit128 scalars; control characters unsupported');
  if (!Number.isFinite(tolerance) || tolerance <= 0) throw Error('Invalid glyph tolerance');
  const rings = font.outline(text, tolerance);
  if (!Array.isArray(rings)) throw Error('Invalid font contours');
  let count = 0;
  const contours = rings.map((r) => {
    if (!Array.isArray(r)) throw Error('Invalid contour');
    count += r.length;
    if (count > 8192) throw Error('Font point limit8192');
    const points: LineProfilePoint[] = r.map((p) => {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite))
        throw Error('Invalid font point');
      return {
        position: [p[0], p[1], 0],
        normal: [0, 0, 1],
        color: [0, 0, 0, 0],
        weight: [0, 0, 0, 0],
      };
    });
    return { points, closed: true };
  });
  const normalized = compoundProfile(contours).contours;
  const orientation = normalizeQuat(frame.orientation);
  if (!orientation) throw Error('Invalid glyph frame orientation');
  return normalized.map((c) => ({
    closed: true,
    points: c.points.map((p, i): LineProfilePoint => {
      const previous = c.points[(i + c.points.length - 1) % c.points.length];
      const next = c.points[(i + 1) % c.points.length];
      if (!previous || !next) throw Error('Invalid glyph contour');
      const edge = (a: LineProfilePoint, b: LineProfilePoint) => {
        const x = b.position[0] - a.position[0];
        const y = b.position[1] - a.position[1];
        const d = Math.hypot(x, y);
        return [y / d, -x / d] as const;
      };
      const a = edge(previous, p);
      const b = edge(p, next);
      const x = a[0] + b[0];
      const y = a[1] + b[1];
      const d = Math.hypot(x, y);
      if (d < 1e-10) throw Error('Degenerate glyph normal');
      const position = rotateVector(orientation, [
        p.position[0] * frame.scale,
        p.position[1] * frame.scale,
        0,
      ]);
      return {
        position: [
          position[0] + frame.position[0],
          position[1] + frame.position[1],
          position[2] + frame.position[2],
        ],
        normal: rotateVector(orientation, [x / d, y / d, 0]),
        color: [...frame.color],
        weight: [...frame.weight],
      };
    }),
  }));
}
