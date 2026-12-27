import { gcd, sign } from '../clipping/rational.js';
import type { Triangle, Tuple } from '../convex.js';
import type { GeometryDiagnostic } from '../types.js';

type Event = readonly [face: number, point: Tuple];
export type SplitPlan =
  | { ok: true; byFace: ReadonlyMap<number, readonly Tuple[]> }
  | { ok: false; diagnostics: readonly GeometryDiagnostic[] };

function compare(a: Tuple, b: Tuple) {
  return (
    sign(a[0] * b[3] - b[0] * a[3]) ||
    sign(a[1] * b[3] - b[1] * a[3]) ||
    sign(a[2] * b[3] - b[2] * a[3])
  );
}

// Both differences have positive denominators, irrelevant for collinearity.
function strictlyBetween(a: Tuple, b: Tuple, p: Tuple) {
  if (compare(a, p) * compare(b, p) >= 0) return false;
  const x = b[0] * a[3] - a[0] * b[3];
  const y = b[1] * a[3] - a[1] * b[3];
  const z = b[2] * a[3] - a[2] * b[3];
  const u = p[0] * a[3] - a[0] * p[3];
  const v = p[1] * a[3] - a[1] * p[3];
  const w = p[2] * a[3] - a[2] * p[3];
  return x * v === y * u && x * w === z * u && y * w === z * v;
}
function canonical([x, y, z, w]: Tuple): Tuple {
  const d = gcd(gcd(x, y), gcd(z, w));
  return [x / d, y / d, z / d, w / d];
}

const key = (a: number, b: number) => (a < b ? `${a}:${b}` : `${b}:${a}`);
const invalid = (message: string): SplitPlan => ({
  ok: false,
  diagnostics: [{ code: 'GEO-E009', message }],
});
const validId = (id: number, length: number) => Number.isInteger(id) && id >= 0 && id < length;

/** Gather only touched edges, then distribute splits even to faces without a cut segment. */
export function planEdgeSplits(
  vertices: readonly Tuple[],
  faces: readonly Triangle[],
  events: readonly Event[],
): SplitPlan {
  if (vertices.some((p) => p[3] <= 0n)) return invalid('Invalid solid vertex denominator');
  for (const face of faces)
    if (!face.every((id) => validId(id, vertices.length)))
      return invalid('Invalid solid vertex index');
  const registry = new Map<string, Map<string, Tuple>>();
  for (const [id, p] of events) {
    if (!validId(id, faces.length) || p[3] <= 0n) return invalid('Invalid solid split event');
    const face = faces[id] as Triangle;
    for (let i = 0; i < 3; i++) {
      const a = face[i] as number;
      const b = face[(i + 1) % 3] as number;
      if (!strictlyBetween(vertices[a] as Tuple, vertices[b] as Tuple, p)) continue;
      const edge = key(a, b);
      const points = registry.get(edge) ?? new Map<string, Tuple>();
      const point = canonical(p);
      points.set(point.join(), point);
      registry.set(edge, points);
      break;
    }
  }
  const byFace = new Map<number, Tuple[]>();
  if (registry.size)
    for (const [id, face] of faces.entries()) {
      const ordered: Tuple[] = [];
      for (let i = 0; i < 3; i++) {
        const a = face[i] as number;
        const b = face[(i + 1) % 3] as number;
        const points = registry.get(key(a, b));
        if (!points) continue;
        const direction = compare(vertices[b] as Tuple, vertices[a] as Tuple);
        for (const p of [...points.values()].sort((u, v) => direction * compare(u, v)))
          ordered.push(p);
      }
      if (ordered.length) byFace.set(id, ordered);
    }
  return { ok: true, byFace };
}
