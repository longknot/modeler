import earcut from 'earcut';
import type { LineProfileContour, LineProfilePoint } from '../ir/index.js';
import { CONTOUR_EPSILON, visitContourPairs } from './contour-index.js';

function at<T>(values: readonly T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw Error('Invalid contour index');
  return value;
}
type Point = readonly [number, number];
const area = (p: readonly Point[]) =>
  p.reduce((s, a, i) => {
    const b = at(p, (i + 1) % p.length);
    return s + a[0] * b[1] - b[0] * a[1];
  }, 0) / 2;
const orient = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const inside = (p: Point, ring: readonly Point[]) => {
  let yes = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const a = at(ring, i);
    const b = at(ring, j);
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      yes = !yes;
  }
  return yes;
};
interface Ring {
  points: readonly LineProfilePoint[];
  xy: Point[];
  area: number;
  parent: Ring | null;
  winding: number;
  kind: 'outer' | 'hole' | null;
}
/** Validates and classifies fixed XY contours using the nonzero winding rule. */
function classifyContours(contours: readonly LineProfileContour[]) {
  if (contours.reduce((n, c) => n + c.points.length, 0) > 8192)
    throw Error('Compound profile point limit 8192');
  const rings: Ring[] = contours.map((c) => {
    if (!c.closed || c.points.length < 3 || c.points.some((p) => Math.abs(p.position[2]) > 1e-9))
      throw Error('Expected closed XY contour');
    const xy: Point[] = c.points.map((p) => [p.position[0], p.position[1]]);
    const a = area(xy);
    if (Math.abs(a) < 1e-10) throw Error('Degenerate contour');
    return { points: c.points, xy, area: a, parent: null, winding: 0, kind: null };
  });
  const edges = rings.flatMap((r, k) =>
    r.xy.map((a, i) => ({ a, b: at(r.xy, (i + 1) % r.xy.length), k, i, n: r.xy.length })),
  );
  const on = (a: Point, b: Point, p: Point) =>
    Math.abs(orient(a, b, p)) < CONTOUR_EPSILON &&
    p[0] >= Math.min(a[0], b[0]) - CONTOUR_EPSILON &&
    p[0] <= Math.max(a[0], b[0]) + CONTOUR_EPSILON &&
    p[1] >= Math.min(a[1], b[1]) - CONTOUR_EPSILON &&
    p[1] <= Math.max(a[1], b[1]) + CONTOUR_EPSILON;
  for (const a of edges) {
    if (Math.hypot(a.a[0] - a.b[0], a.a[1] - a.b[1]) < 1e-10)
      throw Error('Repeated contour vertex');
  }
  visitContourPairs(edges, (i, j) => {
    const a = at(edges, i);
    const b = at(edges, j);
    const adjacent = a.k === b.k && (Math.abs(a.i - b.i) === 1 || Math.abs(a.i - b.i) === a.n - 1);
    if (adjacent) {
      // Adjacent collinear reversal overlaps; straight continuation is valid.
      const joint = a.b === b.a ? a.b : a.a;
      const u = a.a === joint ? a.b : a.a;
      const v = b.a === joint ? b.b : b.a;
      if (
        Math.abs(orient(u, joint, v)) < 1e-10 &&
        (u[0] - joint[0]) * (v[0] - joint[0]) + (u[1] - joint[1]) * (v[1] - joint[1]) > 0
      )
        throw Error('Overlapping adjacent edges');
      return;
    }
    if (
      on(a.a, a.b, b.a) ||
      on(a.a, a.b, b.b) ||
      on(b.a, b.b, a.a) ||
      on(b.a, b.b, a.b) ||
      (orient(a.a, a.b, b.a) * orient(a.a, a.b, b.b) < 0 &&
        orient(b.a, b.b, a.a) * orient(b.a, b.b, a.b) < 0)
    )
      throw Error('Intersecting contours');
  });
  rings.sort((a, b) => Math.abs(b.area) - Math.abs(a.area));
  for (let i = 0; i < rings.length; i++) {
    const r = at(rings, i);
    for (let j = i - 1; j >= 0; j--)
      if (inside(at(r.xy, 0), at(rings, j).xy)) {
        r.parent = at(rings, j);
        break;
      }
    const outside = r.parent?.winding ?? 0;
    r.winding = outside + Math.sign(r.area);
    r.kind =
      outside === 0 && r.winding !== 0 ? 'outer' : outside !== 0 && r.winding === 0 ? 'hole' : null;
    if (r.kind && r.area > 0 !== (r.kind === 'outer')) {
      r.points = [...r.points].reverse();
      r.xy.reverse();
    }
  }
  return rings.filter((r) => r.kind !== null);
}

function groupBoundaries(boundaries: Ring[]) {
  return boundaries
    .filter((r) => r.kind === 'outer')
    .map((outer) => [
      outer,
      ...boundaries.filter((r) => {
        if (r.kind !== 'hole') return false;
        let p = r.parent;
        while (p && !p.kind) p = p.parent;
        return p === outer;
      }),
    ]);
}

export function classifiedPolygons(contours: readonly LineProfileContour[]) {
  return groupBoundaries(classifyContours(contours));
}

export function compoundProfile(contours: readonly LineProfileContour[]) {
  const boundaries = classifyContours(contours);
  return {
    contours: boundaries.map((r) => ({ points: r.points, closed: true })),
    ...triangulateGroups(groupBoundaries(boundaries)),
  };
}

export function polygonGroups(contours: readonly LineProfileContour[], starts: readonly number[]) {
  return starts.map((start, i) => contours.slice(start, starts[i + 1]));
}

export function polygonCaps(contours: readonly LineProfileContour[], starts: readonly number[]) {
  return triangulateGroups(polygonGroups(contours, starts));
}

function triangulateGroups(groups: readonly (readonly (Ring | LineProfileContour)[])[]) {
  const points: LineProfilePoint[] = [];
  const triangles: [number, number, number][] = [];
  for (const group of groups) {
    const flat: number[] = [];
    const holes: number[] = [];
    const offset = points.length;
    for (const r of group) {
      if (flat.length) holes.push(flat.length / 2);
      for (const p of r.points) {
        points.push(p);
        flat.push(p.position[0], p.position[1]);
      }
    }
    const ids = earcut(flat, holes);
    let actual = 0;
    for (let i = 0; i < ids.length; i += 3) {
      const a = at(ids, i);
      const b = at(ids, i + 1);
      const c = at(ids, i + 2);
      actual +=
        Math.abs(
          orient(
            [at(flat, a * 2), at(flat, a * 2 + 1)],
            [at(flat, b * 2), at(flat, b * 2 + 1)],
            [at(flat, c * 2), at(flat, c * 2 + 1)],
          ),
        ) / 2;
      triangles.push([offset + a, offset + b, offset + c]);
    }
    const expected = group.reduce(
      (s, r, i) =>
        s +
        (i === 0 ? 1 : -1) *
          Math.abs(
            'area' in r ? r.area : area(r.points.map((p) => [p.position[0], p.position[1]])),
          ),
      0,
    );
    if (
      !Number.isFinite(actual) ||
      !Number.isFinite(expected) ||
      Math.abs(actual - expected) > Math.max(1e-9, expected * 1e-5)
    )
      throw Error('Cap area mismatch');
  }
  return { points, triangles };
}
