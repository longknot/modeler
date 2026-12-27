import type {
  LineProfile,
  LineProfileContour,
  LineProfilePoint,
  ProfileOperator,
} from '../ir/types.js';
import { type Pair, type Region, type Ring, clipRegions } from './clipping/index.js';
import { classifiedPolygons, polygonGroups } from './compound-profile.js';

/** Convert a source only once. Clipping accepts separate polygons with explicit holes. */
function region(profile: LineProfile): Region {
  const contours = profile.contours ?? (profile.points.length || profile.closed ? [profile] : []);
  const groups = profile.polygonStarts
    ? polygonGroups(contours, profile.polygonStarts)
    : classifiedPolygons(contours);
  return groups.map((group) =>
    group.map((ring) => ring.points.map(({ position: [x, y] }): Pair => [x, y])),
  );
}

function at<T>(values: readonly T[], index: number): T {
  const value = values[index];
  if (value === undefined) throw Error('Missing polygon element');
  return value;
}

function contour(points: Ring): LineProfileContour {
  // All output edges have filled material to their left.
  const normals = points.map(([x, y], i): Pair => {
    const [u, v] = at(points, (i + 1) % points.length);
    const length = Math.hypot(u - x, v - y);
    return [(v - y) / length, (x - u) / length];
  });
  return {
    closed: true,
    points: points.map(([x, y], i): LineProfilePoint => {
      const [a, b] = at(normals, (i + points.length - 1) % points.length);
      const [c, d] = at(normals, i);
      const length = Math.hypot(a + c, b + d);
      if (!length || !Number.isFinite(length)) throw Error('Invalid Boolean boundary normal');
      return {
        position: [x, y, 0],
        normal: [(a + c) / length, (b + d) / length, 0],
        color: [0, 0, 0, 0],
        weight: [0, 0, 0, 0],
      };
    }),
  };
}

export function createProfileClipper() {
  const regions = new WeakMap<LineProfile, Region>();
  function input(profile: LineProfile) {
    const cached = regions.get(profile);
    if (cached) return cached;
    const value = region(profile);
    regions.set(profile, value);
    return value;
  }
  return (op: ProfileOperator, profiles: readonly LineProfile[]): LineProfile => {
    const polygons = clipRegions(op, profiles.map(input));
    const contours: LineProfileContour[] = [];
    const polygonStarts: number[] = [];
    let count = 0;
    for (const polygon of polygons) {
      polygonStarts.push(contours.length);
      for (const ring of polygon) {
        count += ring.length;
        if (count > 8192) throw Error('Boolean profile exceeds 8192 points');
        contours.push(contour(ring));
      }
    }
    const result: LineProfile = {
      points: [],
      closed: false,
      cap: contours.length > 0 && profiles.some((p) => p.cap),
      contours,
      polygonStarts,
    };
    regions.set(result, polygons);
    return result;
  };
}
