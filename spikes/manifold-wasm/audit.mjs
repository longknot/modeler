import assert from 'node:assert/strict';
import { rounded } from '../../src/geometry/clipping/rational.ts';
import { boundary } from '../../src/geometry/solids/boundary.ts';
import {
  dot as exactDot,
  normal as exactNormal,
  exactPoint,
} from '../../src/geometry/solids/exact.ts';

// Independently weld the final xyz stream and validate without orientation repair.
export function audit(g) {
  const { positions: p, normals, weights, colors, materialIds, materials } = g;
  for (const stream of [p, normals, weights, colors]) assert(stream.every(Number.isFinite));
  const vertices = [];
  const faces = [];
  const ids = new Map();
  const areas = {};
  const bounds = [
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.POSITIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
    Number.NEGATIVE_INFINITY,
  ];
  let area = 0;
  let volume = 0;

  let badNormals = 0;
  let back = 0;
  let zero = 0;
  const sub = (a, b) => a.map((x, i) => x - b[i]);
  const cross = ([x, y, z], [u, v, w]) => [y * w - z * v, z * u - x * w, x * v - y * u];
  const dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
  for (let i = 0; i < p.length; i += 12) {
    const xyz = [0, 4, 8].map((j) => Array.from(p.subarray(i + j, i + j + 3)));
    const [a, b, c] = xyz;
    const direction = exactNormal(xyz.map(exactPoint));
    const n = cross(sub(b, a), sub(c, a));
    const size = Math.hypot(...n) / 2;
    const key = JSON.stringify(materials[materialIds[i / 12]].baseColor);
    areas[key] = (areas[key] ?? 0) + size;
    area += size;
    volume += dot(a, n) / 6;
    faces.push(
      xyz.map((q, j) => {
        const offset = (i / 4) * 3 + 3 * j;
        const normal = normals.subarray(offset, offset + 3);
        // Sliver triangles can lose their entire cross product in binary64.
        const alignment = exactDot(direction, exactPoint(Array.from(normal)));
        if (alignment <= 0n || Math.abs(Math.hypot(...normal) - 1) > 1e-5) badNormals++;
        if (alignment < 0n) back++;
        if (alignment === 0n) zero++;
        for (let k = 0; k < 3; k++) {
          bounds[k] = Math.min(bounds[k], q[k]);
          bounds[k + 3] = Math.max(bounds[k + 3], q[k]);
        }
        const key = q.join();
        if (!ids.has(key)) ids.set(key, vertices.push(exactPoint(q)) - 1);
        return ids.get(key);
      }),
    );
  }
  const result = { area, volume, bounds, areas, badNormals, back, zero };
  try {
    const solid = boundary(vertices, faces, []);
    result.shells = solid.shells.map((s) => [s.depth, s.genus]).sort();
    result.exactVolumeRounded = rounded(...solid.volume);
  } catch (e) {
    result.error = e.message;
  }
  return result;
}
