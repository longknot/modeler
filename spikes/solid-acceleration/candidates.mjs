import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { rounded } from '../../src/geometry/clipping/rational.ts';
import { cartesian, corners, edges, separated, triangle } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';

import { diagonalBounds } from './diagonal.mjs';
const axes = [0, 1, 2];
const box = (points) => ({
  bounds: points[0].map((_, k) => {
    const xs = points.map((p) => p[k]);
    return [Math.min(...xs), Math.max(...xs)];
  }),
});

function proxies(face) {
  const p = face.t;
  const xyz = p.map(cartesian);
  const c = axes.map((k) => xyz.reduce((s, v) => s + v[k], 0) / 3);
  const r = Math.max(...xyz.map((v) => Math.hypot(...v.map((q, i) => q - c[i]))));
  // Each test keeps the original faces. Midpoints are only used for child boxes.
  const m = edges(p).map(([a, b]) =>
    axes.map((i) => rounded(a[i] * b[3] + b[i] * a[3], 2n * a[3] * b[3])),
  );
  const children = [box(m), ...xyz.map((v, i) => box([v, m[i], m[(i + 2) % 3]]))];
  return { c, r, children };
}

function measure(s) {
  const start = performance.now();
  const shapes = s.faces.map((f) => triangle(corners(s.vertices, f)));
  const indexed = performance.now();
  const index = new FaceIndex(shapes);
  const built = performance.now();
  const hits = shapes.map((f, i) => index.query(f, i));
  const ending = performance.now();
  const bounds = diagonalBounds();
  const proxy = shapes.map(proxies);
  const counts = {
    faces: s.faces.length,
    shared: 0,
    boxes: 0,
    centroid: 0,
    diagonal: 0,
    midpoint: 0,
    both: 0,
    childHits: 0,
  };
  for (const [i, ids] of hits.entries())
    for (const j of ids) {
      const a = proxy[i];
      const b = proxy[j];
      counts.boxes++;
      // Floating sphere estimate for comparison only. Never used as a filter.
      const ball = Math.hypot(...a.c.map((q, k) => q - b.c[k])) <= a.r + b.r;
      const pass = !separated(bounds(shapes[i]), bounds(shapes[j]));
      let children = 0;
      for (const l of a.children) for (const r of b.children) if (!separated(l, r)) children++;
      if (s.faces[i].some((v) => s.faces[j].includes(v))) {
        counts.shared++;
        assert(pass && children);
      }
      if (ball) counts.centroid++;
      if (pass) counts.diagonal++;
      if (children) counts.midpoint++;
      if (children && pass) counts.both++;
      counts.childHits += children;
    }
  return { ...counts, shapeMs: indexed - start, indexMs: built - indexed, queryMs: ending - built };
}
const dir = process.argv[2];
for (const fixture of process.argv.slice(3)) {
  const map = deserialize(readFileSync(join(dir, fixture)));
  for (const [name, s] of map) console.log(JSON.stringify({ name, ...measure(s) }));
}
