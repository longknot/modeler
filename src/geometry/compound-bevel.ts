import type { LineProfile, LineProfileContour, LineProfilePoint, Vec3 } from '../ir/index.js';
import { compoundProfile } from './compound-profile.js';

type Point = readonly [number, number];
interface Motion {
  readonly p: Point;
  readonly v: Point;
}
const EPS = 1e-9;
const cross = (a: Point, b: Point) => a[0] * b[1] - a[1] * b[0];
const minus = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]];
const at = (a: Motion, t: number): Point => [a.p[0] + t * a.v[0], a.p[1] + t * a.v[1]];
function item<T>(values: readonly T[], i: number): T {
  const v = values[i];
  if (v === undefined) throw Error('Missing contour vertex');
  return v;
}

/** Continuous separation for parallel offset edges with affine vertex motion.
 * EPS=1e-9 bounds incidence/root ambiguity. Normalized quadratic coefficients
 * below1e-12 are treated as linear/collinear; edge direction dots <=1e-12
 * conservatively reject collapse. Geometry corners/edges use1e-10 below.
 */
export function validateMovingContours(
  start: readonly (readonly Point[])[],
  end: readonly (readonly Point[])[],
  crossOnly = false,
): void {
  if (start.length !== end.length) throw Error('Contour topology changed');
  const contours = start.map((ring, k) => {
    const target = item(end, k);
    if (target.length !== ring.length || ring.length < 3) throw Error('Contour topology changed');
    return ring.map((p, i): Motion => ({ p, v: minus(item(target, i), p) }));
  });
  const edges = contours.flatMap((ring, k) =>
    ring.map((a, i) => ({ a, b: item(ring, (i + 1) % ring.length), k, i, n: ring.length })),
  );
  for (const e of crossOnly ? [] : edges) {
    const original = minus(e.b.p, e.a.p);
    const last = minus(at(e.b, 1), at(e.a, 1));
    if (original[0] * last[0] + original[1] * last[1] <= 1e-12)
      throw Error(`Collapsed or reversed offset edge at contour ${e.k}, vertex ${e.i}`);
  }
  function incidence(p: Motion, a: Motion, b: Motion): void {
    const v = minus(b.p, a.p);
    const dv = minus(b.v, a.v);
    const u = minus(p.p, a.p);
    const du = minus(p.v, a.v);
    let A = cross(dv, du);
    let B = cross(v, du) + cross(dv, u);
    let C = cross(v, u);
    const scale = Math.max(Math.abs(A), Math.abs(B), Math.abs(C));
    const times: number[] = [];
    if (scale < 1e-12) {
      // Identically collinear: overlap can begin at endpoint coincidence.
      times.push(0, 1);
      for (const q of [a, b])
        for (const axis of [0, 1] as const) {
          const d = p.v[axis] - q.v[axis];
          if (Math.abs(d) > 1e-14) times.push((q.p[axis] - p.p[axis]) / d);
        }
    } else {
      A /= scale;
      B /= scale;
      C /= scale;
      if (Math.abs(A) < 1e-12) {
        if (Math.abs(B) > 1e-12) times.push(-C / B);
      } else {
        const discriminant = B * B - 4 * A * C;
        if (discriminant >= -1e-12) {
          const root = Math.sqrt(Math.max(0, discriminant));
          const q = -0.5 * (B + (B < 0 ? -root : root));
          if (q === 0) times.push(-B / (2 * A));
          else times.push(q / A, C / q);
        }
      }
    }
    for (const raw of times) {
      if (!Number.isFinite(raw) || raw < -EPS || raw > 1 + EPS) continue;
      const t = Math.max(0, Math.min(1, raw));
      const P = at(p, t);
      const L = at(a, t);
      const R = at(b, t);
      const edge = minus(R, L);
      if (
        Math.abs(cross(edge, minus(P, L))) <= EPS * (1 + Math.hypot(...edge)) &&
        P[0] >= Math.min(L[0], R[0]) - EPS &&
        P[0] <= Math.max(L[0], R[0]) + EPS &&
        P[1] >= Math.min(L[1], R[1]) - EPS &&
        P[1] <= Math.max(L[1], R[1]) + EPS
      )
        throw Error('Offset contours touch or cross');
    }
  }
  for (let i = 0; i < edges.length; i++)
    for (let j = i + 1; j < edges.length; j++) {
      const a = item(edges, i);
      const b = item(edges, j);
      if (crossOnly && a.k === b.k) continue;
      if (a.k === b.k && (Math.abs(a.i - b.i) === 1 || Math.abs(a.i - b.i) === a.n - 1)) continue;
      incidence(a.a, b.a, b.b);
      incidence(a.b, b.a, b.b);
      incidence(b.a, a.a, a.b);
      incidence(b.b, a.a, a.b);
    }
}

export function compoundBevelRings(profile: LineProfile, length: number) {
  const b = profile.bevel;
  if (
    !b ||
    !profile.cap ||
    !profile.contours ||
    !Number.isFinite(length) ||
    (!b.permissive && length <= 2 * b.depth)
  )
    throw Error('Invalid compound bevel');
  const classified = compoundProfile(profile.contours);
  const original = classified.contours;
  if (!original.length) throw Error('Empty compound bevel');
  const joins = original.map((contour) => {
    const p = contour.points;
    const normals = p.map((v, i): Point => {
      const next = item(p, (i + 1) % p.length).position;
      const dx = next[0] - v.position[0];
      const dy = next[1] - v.position[1];
      const l = Math.hypot(dx, dy);
      if (!Number.isFinite(l) || l < 1e-10) throw Error('Degenerate offset edge');
      return [dy / l, -dx / l];
    });
    return p.map((_, i): readonly Point[] => {
      const a = item(normals, (i + p.length - 1) % p.length);
      const c = item(normals, i);
      const denom = 1 + a[0] * c[0] + a[1] * c[1];
      const sum: Point = [a[0] + c[0], a[1] + c[1]];
      const size = Math.hypot(...sum);
      const limit = b.miterlimit;
      if (limit !== undefined && size > 1e-14 && size / denom > limit) {
        const u: Point = [sum[0] / size, sum[1] / size];
        const t: Point = [-u[1], u[0]];
        return [a, c].map((n): Point => {
          const tangent = n[0] * t[0] + n[1] * t[1];
          if (Math.abs(tangent) < 1e-14) throw Error('Undefined clipped miter');
          const f = (1 - limit * (n[0] * u[0] + n[1] * u[1])) / tangent;
          return [limit * u[0] + f * t[0], limit * u[1] + f * t[1]];
        });
      }
      if (denom < 1e-10) throw Error('Reversing offset corner');
      return [[(a[0] + c[0]) / denom, (a[1] + c[1]) / denom]];
    });
  });
  const offsets = joins.map((c) => c.flat());
  const expanded = original.map((c, ci) => ({
    ...c,
    points: c.points.flatMap((p, i) => item(item(joins, ci), i).map(() => p)),
  }));
  const moved = (distance: number): LineProfileContour[] =>
    expanded.map((c, k) => ({
      closed: true,
      points: c.points.map((p, i) => {
        const o = item(item(offsets, k), i);
        return {
          ...p,
          position: [p.position[0] - distance * o[0], p.position[1] - distance * o[1], 0] as Vec3,
        };
      }),
    }));
  const inset = moved(b.width);
  if (inset.some((c) => c.points.some((p) => !p.position.every(Number.isFinite))))
    throw Error('Nonfinite inset');
  const xy = (contours: readonly LineProfileContour[]) =>
    contours.map((c) => c.points.map((p) => [p.position[0], p.position[1]] as Point));
  if (!b.permissive) validateMovingContours(xy(original), xy(inset));
  const corresponding = new Map<LineProfilePoint, LineProfilePoint>();
  const wedges: { a: LineProfilePoint; b: LineProfilePoint; next: LineProfilePoint }[] = [];
  for (const [ci, c] of original.entries()) {
    let index = 0;
    for (const [i, p] of c.points.entries()) {
      corresponding.set(p, item(item(inset, ci).points, index));
      if (item(item(joins, ci), i).length === 2)
        wedges.push({
          a: p,
          b: item(item(inset, ci).points, index + 1),
          next: item(c.points, (i + 1) % c.points.length),
        });
      index += item(item(joins, ci), i).length;
    }
  }
  const points = classified.points.map((p) => {
    const v = corresponding.get(p);
    if (!v) throw Error('Missing cap vertex');
    return v;
  });
  const ids = new Map(classified.points.map((p, i) => [p, i]));
  const triangles = [...classified.triangles];
  for (const wedge of wedges) {
    const a = ids.get(wedge.a);
    const next = ids.get(wedge.next);
    if (a === undefined || next === undefined) throw Error('Missing wedge');
    const index = points.length;
    points.push(wedge.b);
    triangles.push([a, index, next]);
  }
  const caps = b.permissive ? { ...classified, points, triangles } : compoundProfile(inset);
  if (!b.permissive && caps.contours.length !== original.length)
    throw Error('Offset material topology changed');
  const ring = (k: number, top: boolean) => {
    const theta = (k * Math.PI) / (2 * b.segments);
    const distance = b.width * (1 - Math.sin(theta));
    const z = top ? length - b.depth * (1 - Math.cos(theta)) : b.depth * (1 - Math.cos(theta));
    return moved(distance).map((c, ci) =>
      c.points.map((p, i): LineProfilePoint => {
        const o = item(item(offsets, ci), i);
        const l = Math.hypot(...o);
        const nr = b.segments === 1 ? b.depth : Math.sin(theta);
        const nz = (top ? 1 : -1) * (b.segments === 1 ? b.width : Math.cos(theta));
        const n = Math.hypot(nr, nz);
        return {
          ...p,
          position: [p.position[0], p.position[1], z],
          normal: [(nr * o[0]) / l / n, (nr * o[1]) / l / n, nz / n],
        };
      }),
    );
  };
  const levels = [
    ...Array.from({ length: b.segments + 1 }, (_, k) => ring(k, false)),
    ...Array.from({ length: b.segments + 1 }, (_, k) => ring(b.segments - k, true)),
  ];
  return { contourRings: original.map((_, i) => levels.map((level) => item(level, i))), caps };
}
