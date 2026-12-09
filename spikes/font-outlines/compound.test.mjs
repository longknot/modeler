import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { after, test } from 'node:test';
import { createServer } from '../../node_modules/vite/dist/node/index.js';
import { flatten, triangulate } from './geometry.mjs';
import { parseFont } from './parsers.mjs';
const server = await createServer({
  root: new URL('./', import.meta.url).pathname,
  configFile: false,
  server: { middlewareMode: true },
  logLevel: 'silent',
});
after(() => server.close());
const { sweepCompound, fromFontContours, fromLineProfile, sweepFrames } =
  await server.ssrLoadModule('/compound-profile.mjs');
const { buildGeometry } = await server.ssrLoadModule(
  new URL('../../src/geometry/index.ts', import.meta.url).pathname,
);
function manifold(g) {
  const edges = new Map();
  let volume = 0;
  const point = (i) => Array.from(g.positions.slice(i, i + 3));
  for (let t = 0; t < g.positions.length / 12; t++) {
    const p = [point(t * 12), point(t * 12 + 4), point(t * 12 + 8)];
    const u = p[1].map((v, k) => v - p[0][k]);
    const v = p[2].map((x, k) => x - p[0][k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const stored = [0, 1, 2].map(
      (k) => g.normals[t * 9 + k] + g.normals[t * 9 + 3 + k] + g.normals[t * 9 + 6 + k],
    );
    assert.ok(
      n.reduce((s, x, k) => s + x * stored[k], 0) > 0,
      'Outward triangle agrees with stored normals',
    );
    volume +=
      (p[0][0] * (p[1][1] * p[2][2] - p[1][2] * p[2][1]) +
        p[0][1] * (p[1][2] * p[2][0] - p[1][0] * p[2][2]) +
        p[0][2] * (p[1][0] * p[2][1] - p[1][1] * p[2][0])) /
      6;
    for (let i = 0; i < 3; i++) {
      const a = p[i].map((x) => x.toFixed(5)).join(',');
      const b = p[(i + 1) % 3].map((x) => x.toFixed(5)).join(',');
      const key = [a, b].sort().join('|');
      const e = edges.get(key) ?? { count: 0, orientation: 0 };
      e.count++;
      e.orientation += a < b ? 1 : -1;
      edges.set(key, e);
    }
  }
  assert.ok(
    [...edges.values()].every((e) => e.count === 2 && e.orientation === 0),
    'Closed oriented manifold',
  );
  assert.ok(volume > 0, 'Positive signed volume');
  return volume;
}
const fixture = async () => {
  const b = await readFile('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf');
  return parseFont(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), 'typr');
};
test('O B i compound sweeps preserve holes/components, manifold and end-only caps', async () => {
  const f = await fixture();
  for (const [char, holes, contours] of [
    ['O', 1, 2],
    ['B', 2, 3],
    ['i', 0, 2],
  ]) {
    const g = f.glyph(char.codePointAt(0));
    const paths = flatten(
      g.commands.map((c) =>
        Object.fromEntries(Object.entries(c).map(([k, v]) => [k, k === 'type' ? v : v / f.units])),
      ),
      0.003,
    );
    const shape = fromFontContours(paths);
    const prepared = triangulate(paths);
    for (const mode of ['straight', 'twist', 'taper', 'bend']) {
      const result = sweepCompound(shape, sweepFrames(mode, 1));
      assert.equal(result.holes, holes);
      assert.equal(result.contours, contours);
      assert.equal(result.capTriangles, prepared.triangles.length * 2);
      assert.equal(
        result.sideTriangles,
        shape.contours.reduce((s, r) => s + r.points.length, 0) * (result.frames - 1) * 2,
      );
      const vol = manifold(result.geometry);
      if (mode === 'straight') assert.ok(Math.abs(vol - prepared.filledArea) < 1e-5);
    }
  }
});
test('existing single-contour adapter preserves exact production buffers and attributes', () => {
  const profile = {
    points: [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ].map(([x, y]) => ({
      position: [x, y, 0],
      normal: [x, y, 0],
      color: [x / 10, y / 10, 0, 0],
      weight: [0, 0.2, 0.3, 0],
    })),
    closed: true,
    cap: true,
  };
  for (const cap of [true, false])
    for (const closed of [true, false]) {
      if (cap && !closed) continue;
      const p = { ...profile, cap, closed };
      const frames = sweepFrames('twist', 1)
        .slice(0, 3)
        .map((f, i) => ({
          ...f,
          bone: i + 1,
          color: [0.2, 0.3, 0.4, 0],
          weight: [0.1, 0, 0, 0.4],
          material: { metallicity: 0.5, baseColor: [0.6, 0.4, 0.2] },
        }));
      const stream = {
        irVersion: 1,
        commands: frames
          .slice(1)
          .map((to, i) => ({ kind: 'segment', command: 'LINETO', from: frames[i], to, path: 0 })),
        lineProfile: p,
      };
      const original = buildGeometry(stream);
      assert.ok(original.ok);
      assert.deepEqual(sweepCompound(fromLineProfile(p), frames).geometry, original.buffers);
    }
});
test('compound caps preserve endpoint/profile attributes and material/bone assignment', () => {
  const shape = fromFontContours([
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
    [
      [-0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
      [0.5, -0.5],
    ],
  ]);
  for (const r of shape.contours)
    for (const p of r.points) {
      p.color = [0.1, 0.2, 0.3, 0];
      p.weight = [0.3, 0, 0.1, 0];
    }
  const frames = sweepFrames('straight', 1).map((f, i) => ({
    ...f,
    bone: i + 2,
    color: [0.2, 0.3, 0.4, 0],
    weight: [0, 0.2, 0, 0.4],
    material: { reflectivity: 0.2, baseColor: [0.8, 0.4, 0.2] },
  }));
  const result = sweepCompound(shape, frames);
  manifold(result.geometry);
  const g = result.geometry;
  assert.deepEqual(new Set(g.bones), new Set([2, 3]));
  for (let i = 0; i < g.bones.length; i++) {
    for (let k = 0; k < 4; k++) {
      assert.ok(Math.abs(g.colors[i * 4 + k] - [0.3, 0.5, 0.7, 0][k]) < 1e-6);
      assert.ok(Math.abs(g.weights[i * 4 + k] - [0.3, 0.2, 0.1, 0.4][k]) < 1e-6);
    }
    assert.ok(g.materialIds[Math.floor(i / 3)] < g.materials.length);
  }
  assert.ok(g.materials.every((m) => m.reflectivity === 0.2));
});
test('invalid/collapsed frames, open caps and pathological profiles fail explicitly', () => {
  const shape = fromFontContours([
    [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ],
  ]);
  const frames = sweepFrames('straight', 1);
  assert.throws(() => sweepCompound(shape, [frames[0], { ...frames[1], scale: 0 }]));
  assert.throws(() => sweepCompound(shape, [frames[0], frames[0]]));
  assert.throws(() =>
    sweepCompound(
      { ...shape, contours: shape.contours.map((r) => ({ ...r, closed: false })) },
      frames,
    ),
  );
  assert.throws(() =>
    sweepCompound(shape, [{ ...frames[0], orientation: [0, 0, 0, 0] }, frames[1]]),
  );
});
