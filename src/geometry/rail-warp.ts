import type { MutableFrame } from '../evaluator/frame.js';
import type { LineProfileContour, LineProfilePoint, Vec3, Vec4 } from '../ir/index.js';
import { normalizeQuat, rotateVector } from '../math/quaternions.js';
import { compoundProfile } from './compound-profile.js';
type P = LineProfilePoint;
function at<T>(a: readonly T[], i: number): T {
  const p = a[i];
  if (p === undefined) throw Error('Missing rail point');
  return p;
}
export function warpProfile(
  lower: readonly P[],
  upper: readonly P[],
  source: readonly LineProfileContour[],
  rect: readonly [number, number, number, number],
  frame: MutableFrame,
) {
  for (const rail of [lower, upper]) {
    if (rail.length < 2 || at(rail, 0).weight[0] !== 0 || at(rail, rail.length - 1).weight[0] !== 1)
      throw Error('Rails must span u=0..1');
    rail.forEach((p, i) => {
      if (
        !p.position.every(Number.isFinite) ||
        Math.abs(p.position[2]) > 1e-9 ||
        !Number.isFinite(p.weight[0]) ||
        (i > 0 && p.weight[0] <= at(rail, i - 1).weight[0])
      )
        throw Error('Invalid XY rail or u order');
    });
  }
  const rings = source.length ? compoundProfile(source).contours : [];
  if (!rings.length) return [];
  const uv = (p: P) => {
    const u = (p.position[0] - rect[0]) / (rect[2] - rect[0]);
    if (u < -1e-9 || u > 1 + 1e-9) throw Error('Source outside rail u range');
    return [Math.max(0, Math.min(1, u)), (p.position[1] - rect[1]) / (rect[3] - rect[1])] as const;
  };
  const sample = (rail: readonly P[], u: number): readonly [number, number] => {
    let i = 1;
    while (i < rail.length - 1 && at(rail, i).weight[0] < u) i++;
    const a = at(rail, i - 1);
    const b = at(rail, i);
    const t = (u - a.weight[0]) / (b.weight[0] - a.weight[0]);
    return [
      a.position[0] + t * (b.position[0] - a.position[0]),
      a.position[1] + t * (b.position[1] - a.position[1]),
    ];
  };
  const knots = [
    ...new Set([0, 1, ...lower.map((p) => p.weight[0]), ...upper.map((p) => p.weight[0])]),
  ].sort((a, b) => a - b);
  const vs = rings.flatMap((r) => r.points.map((p) => uv(p)[1]));
  let sign = 0;
  for (let i = 1; i < knots.length; i++) {
    const a = at(knots, i - 1);
    const b = at(knots, i);
    const l0 = sample(lower, a);
    const l1 = sample(lower, b);
    const h0 = sample(upper, a);
    const h1 = sample(upper, b);
    for (const v of [Math.min(...vs), Math.max(...vs)])
      for (const t of [0, 1]) {
        const dx = ((1 - v) * (l1[0] - l0[0]) + v * (h1[0] - h0[0])) / (b - a);
        const dy = ((1 - v) * (l1[1] - l0[1]) + v * (h1[1] - h0[1])) / (b - a);
        const wx = (1 - t) * (h0[0] - l0[0]) + t * (h1[0] - l1[0]);
        const wy = (1 - t) * (h0[1] - l0[1]) + t * (h1[1] - l1[1]);
        const det = dx * wy - dy * wx;
        if (!Number.isFinite(det) || Math.abs(det) <= 1e-10 || (sign && Math.sign(det) !== sign))
          throw Error('Folded or collapsed rail map');
        sign = Math.sign(det);
      }
  }
  const splits = [...new Set([...knots, ...Array.from({ length: 129 }, (_, i) => i / 128)])].sort(
    (a, b) => a - b,
  );
  const mapped: LineProfileContour[] = [];
  let count = 0;
  const mix4 = (a: Vec4, b: Vec4, t: number): Vec4 =>
    [0, 1, 2, 3].map((i) => at(a, i) + (at(b, i) - at(a, i)) * t) as unknown as Vec4;
  for (const ring of rings) {
    const points: P[] = [];
    ring.points.forEach((a, i) => {
      const b = at(ring.points, (i + 1) % ring.points.length);
      const ua = uv(a)[0];
      const ub = uv(b)[0];
      const ts = [
        0,
        ...splits
          .filter((u) => u > Math.min(ua, ub) + 1e-12 && u < Math.max(ua, ub) - 1e-12)
          .map((u) => (u - ua) / (ub - ua)),
      ].sort((a, b) => a - b);
      for (const t of ts) {
        if (++count > 8192) throw Error('Warp point limit8192');
        const p: P = {
          position: [
            a.position[0] + t * (b.position[0] - a.position[0]),
            a.position[1] + t * (b.position[1] - a.position[1]),
            0,
          ],
          normal: [0, 0, 1],
          color: mix4(a.color, b.color, t),
          weight: mix4(a.weight, b.weight, t),
        };
        const [u, v] = uv(p);
        const l = sample(lower, u);
        const h = sample(upper, u);
        points.push({
          ...p,
          position: [(1 - v) * l[0] + v * h[0], (1 - v) * l[1] + v * h[1], 0],
        });
      }
    });
    mapped.push({ closed: true, points });
  }
  const normalized = compoundProfile(mapped).contours;
  if (!Number.isFinite(frame.scale) || frame.scale === 0) throw Error('Collapsed warp frame');
  const q = normalizeQuat(frame.orientation);
  if (!q) throw Error('Invalid warp frame');
  const result = normalized.map((r) => ({
    closed: true,
    points: r.points.map((p, i): P => {
      const prev = at(r.points, (i + r.points.length - 1) % r.points.length);
      const next = at(r.points, (i + 1) % r.points.length);
      const edge = (a: P, b: P) => {
        const x = b.position[0] - a.position[0];
        const y = b.position[1] - a.position[1];
        const d = Math.hypot(x, y);
        return [y / d, -x / d] as const;
      };
      const a = edge(prev, p);
      const b = edge(p, next);
      const d = Math.hypot(a[0] + b[0], a[1] + b[1]);
      if (d < 1e-10) throw Error('Invalid warped normal');
      const v = rotateVector(q, p.position.map((x) => x * frame.scale) as unknown as Vec3);
      return {
        ...p,
        position: [v[0] + frame.position[0], v[1] + frame.position[1], v[2] + frame.position[2]],
        normal: rotateVector(q, [
          ((a[0] + b[0]) / d) * Math.sign(frame.scale),
          ((a[1] + b[1]) / d) * Math.sign(frame.scale),
          0,
        ]),
        color: p.color.map((x, i) => x + at(frame.color, i)) as unknown as Vec4,
        weight: p.weight.map((x, i) => x + at(frame.weight, i)) as unknown as Vec4,
      };
    }),
  }));
  compoundProfile(result);
  return result;
}
