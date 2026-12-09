import type { Vec3 } from '../../src/ir/index.js';
import { addScaled, cross, dot, subtract } from '../../src/math/vectors.js';
/** Triangle-area proposal metadata. Exact finite-triangle distance guards emitter overlap. */
export function planarPhotonTarget(
  packed: Float32Array,
  at: number,
  light: readonly number[],
  radius: number,
): number | null {
  const vector = (i: number): Vec3 => [packed[i] ?? 0, packed[i + 1] ?? 0, packed[i + 2] ?? 0];
  const a = vector(at);
  const b = vector(at + 12);
  const c = vector(at + 24);
  const ab = subtract(b, a);
  const ac = subtract(c, a);
  const g = cross(ab, ac);
  const size = Math.hypot(...g);
  if (!(size > 2e-15) || !Number.isFinite(size)) return null;
  const n: Vec3 = [g[0] / size, g[1] / size, g[2] / size];
  const origin: Vec3 = [light[0] ?? 0, light[1] ?? 0, light[2] ?? 0];
  const height = dot(subtract(origin, a), n);
  const projection = addScaled(origin, n, -height);
  const insideEdge = (v: Vec3, w: Vec3) =>
    dot(cross(subtract(w, v), subtract(projection, v)), n) >= 0;
  const inside = insideEdge(a, b) && insideEdge(b, c) && insideEdge(c, a);
  const edgeDistance = (v: Vec3, w: Vec3) => {
    const edge = subtract(w, v);
    const t = Math.max(0, Math.min(1, dot(subtract(origin, v), edge) / dot(edge, edge)));
    return Math.hypot(...subtract(origin, addScaled(v, edge, t)));
  };
  const distance = inside
    ? Math.abs(height)
    : Math.min(edgeDistance(a, b), edgeDistance(b, c), edgeDistance(c, a));
  if (distance <= radius + 0.0001) throw Error('Photon emitter must not overlap a planar mirror');
  const center: Vec3 = [
    (a[0] + b[0] + c[0]) / 3,
    (a[1] + b[1] + c[1]) / 3,
    (a[2] + b[2] + c[2]) / 3,
  ];
  const delta = subtract(center, origin);
  const d2 = dot(delta, delta);
  // Comparable to sphere r²/d²; proposal weights need not be exact solid angles.
  return (size * 0.5 * Math.abs(height)) / (Math.PI * d2 * Math.sqrt(d2));
}
