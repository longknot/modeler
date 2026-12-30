import type { Vec3 } from '../ir/index.js';
import { addScaled, cross, dot, normalize, subtract } from '../math/vectors.js';
import { buildBvh } from '../render/pathtracer/bvh.js';

export interface SurfaceHit {
  readonly position: Vec3;
  /** Unit winding normal, including on back-face hits. */
  readonly geometricNormal: Vec3;
  /** Zero-based triangle in the original snapshot. */
  readonly triangleIndex: number;
  /** Weights in original corner order. */
  readonly barycentric: Vec3;
  /** Unsigned world-space distance. */
  readonly distance: number;
}

function vertex(p: Float32Array, i: number): Vec3 {
  return [p[i] as number, p[i + 1] as number, p[i + 2] as number];
}

// Shear along the dominant axis so the ray projects to (0,0). Adjacent
// faces evaluate the same two products in opposite order on a shared edge.
function rayProjection(d: Vec3, magnitude: number) {
  let k = 0;
  if (Math.abs(d[1]) > Math.abs(d[0])) k = 1;
  if (Math.abs(d[2]) > Math.abs(d[k] as number)) k = 2;
  const i = (k + 1) % 3;
  const j = (k + 2) % 3;
  const dz = d[k] as number;
  // Keep the common dz factor. Dividing first can move an exact edge
  // intersection just outside the projected triangle.
  const sx = d[i] as number;
  const sy = d[j] as number;
  return (a: Vec3, b: Vec3, c: Vec3, n: Vec3) => {
    const az = a[k] as number;
    const bz = b[k] as number;
    const cz = c[k] as number;
    const ax = (a[i] as number) * dz - az * sx;
    const ay = (a[j] as number) * dz - az * sy;
    const bx = (b[i] as number) * dz - bz * sx;
    const by = (b[j] as number) * dz - bz * sy;
    const cx = (c[i] as number) * dz - cz * sx;
    const cy = (c[j] as number) * dz - cz * sy;
    const u = bx * cy - by * cx;
    const v = cx * ay - cy * ax;
    const w = ax * by - ay * bx;
    if ((u < 0 || v < 0 || w < 0) && (u > 0 || v > 0 || w > 0)) return null;
    const det = u + v + w;
    if (!det) return null;
    const barycentric: Vec3 = [u / det || 0, v / det || 0, w / det || 0];
    // Recover depth on the dominant axis before converting to world units.
    const depth = az + barycentric[1] * (bz - az) + barycentric[2] * (cz - az);
    const distance = dot(a, n) === 0 ? 0 : depth / (dz / magnitude);
    return { distance, barycentric };
  };
}

// Use offsets so constant coordinates survive interpolation exactly.
function interpolate(a: Vec3, b: Vec3, c: Vec3, [, v, w]: Vec3): Vec3 {
  return [
    a[0] + v * (b[0] - a[0]) + w * (c[0] - a[0]),
    a[1] + v * (b[1] - a[1]) + w * (c[1] - a[1]),
    a[2] + v * (b[2] - a[2]) + w * (c[2] - a[2]),
  ];
}

function closest(origin: Vec3, a: Vec3, b: Vec3, c: Vec3, n: Vec3) {
  const ab = subtract(b, a);
  const bc = subtract(c, b);
  const ca = subtract(a, c);
  const ap = subtract(origin, a);
  const bp = subtract(origin, b);
  const cp = subtract(origin, c);
  const u = dot(n, cross(bc, bp));
  const v = dot(n, cross(ca, cp));
  const w = dot(n, cross(ab, ap));
  const sum = u + v + w;
  if (u >= 0 && v >= 0 && w >= 0 && sum > 0) {
    const barycentric: Vec3 = [u / sum, v / sum, w / sum];
    const position = dot(ap, n) === 0 ? origin : interpolate(a, b, c, barycentric);
    return { position, barycentric, distance: Math.hypot(...subtract(position, origin)) };
  }
  // An exterior projection has its minimum on a closed edge.
  let distance = Number.POSITIVE_INFINITY;
  let position = a;
  let barycentric: Vec3 = [1, 0, 0];
  function edge(start: Vec3, end: Vec3, axis: Vec3, offset: Vec3, index: number) {
    const t = Math.max(0, Math.min(1, dot(offset, axis) / dot(axis, axis)));
    const p = t === 1 ? end : addScaled(start, axis, t);
    const d = Math.hypot(...subtract(origin, p));
    if (d >= distance) return;
    distance = d;
    position = p;
    barycentric = index === 0 ? [1 - t, t, 0] : index === 1 ? [0, 1 - t, t] : [t, 0, 1 - t];
  }
  edge(a, b, ab, ap, 0);
  edge(b, c, bc, bp, 1);
  edge(c, a, ca, cp, 2);
  return { position, barycentric, distance };
}

export function indexTriangles(positions: Float32Array) {
  if (!positions.length) return () => null;
  const tree = buildBvh(positions);
  const bounds = new Float32Array(tree.nodes);
  const links = new Uint32Array(bounds.buffer);
  return (origin: Vec3, min: number, limit: number, direction?: Vec3): SurfaceHit | null => {
    let max = limit;
    const magnitude = direction ? Math.hypot(...direction) : 1;
    const project = direction && rayProjection(direction, magnitude);
    let best: SurfaceHit | null = null;

    // Lower bound for a point, or the start of the ray's slab interval.
    function lower(node: number) {
      let near = min;
      let far = max;
      let squared = 0;
      for (let axis = 0; axis < 3; axis++) {
        const i = node * 8 + axis;
        const x = origin[axis] as number;
        const lo = (bounds[i] as number) - x;
        const hi = (bounds[i + 4] as number) - x;
        if (!direction) {
          const gap = Math.max(lo, -hi, 0);
          squared += gap * gap;
        } else {
          const d = (direction[axis] as number) / magnitude;
          if (!d) {
            if (lo > 0 || hi < 0) return Number.POSITIVE_INFINITY;
          } else {
            near = Math.max(near, (d > 0 ? lo : hi) / d);
            far = Math.min(far, (d > 0 ? hi : lo) / d);
            if (near > far) return Number.POSITIVE_INFINITY;
          }
        }
      }
      return direction ? near : Math.sqrt(squared);
    }
    function visit(node: number, entry: number) {
      if (entry > max || entry === Number.POSITIVE_INFINITY) return;
      const leaf = links[node * 8 + 7] as number;
      if (!leaf) {
        // Preorder puts the right child at the left child's escape link.
        const left = node + 1;
        const right = links[left * 8 + 3] as number;
        const l = lower(left);
        const r = lower(right);
        if (l <= r) {
          visit(left, l);
          visit(right, r);
        } else {
          visit(right, r);
          visit(left, l);
        }
        return;
      }
      const first = leaf >>> 3;
      for (let i = first; i < first + (leaf & 7); i++) {
        const triangleIndex = tree.indices[i] as number;
        const base = triangleIndex * 12;
        const a = vertex(positions, base);
        const b = vertex(positions, base + 4);
        const c = vertex(positions, base + 8);
        const n = cross(subtract(b, a), subtract(c, a));
        if (!dot(n, n)) continue;
        let result: ReturnType<typeof closest>;
        if (project && direction) {
          if (dot(n, direction) === 0) continue;
          const hit = project(subtract(a, origin), subtract(b, origin), subtract(c, origin), n);
          if (!hit) continue;
          result = { ...hit, position: interpolate(a, b, c, hit.barycentric) };
        } else result = closest(origin, a, b, c, n);
        const { distance } = result;
        if (
          distance < min ||
          distance > max ||
          (distance === max && best && best.triangleIndex <= triangleIndex)
        )
          continue;
        const geometricNormal = normalize(n);
        if (!geometricNormal) continue;
        best = { ...result, triangleIndex, geometricNormal };
        max = distance;
      }
    }
    visit(0, lower(0));
    return best;
  };
}
