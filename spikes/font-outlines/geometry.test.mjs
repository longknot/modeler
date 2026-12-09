import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { area, extrude, flatten, triangulate } from './geometry.mjs';
import { parseFont } from './parsers.mjs';
const square = (l, h) => [
  [l, l],
  [h, l],
  [h, h],
  [l, h],
];
test('nested contours preserve nonzero holes and islands', () => {
  const t = triangulate([square(0, 10), square(2, 8).reverse(), square(4, 6)]);
  assert.equal(t.holes, 1);
  assert.equal(t.filledArea, 68);
  assert.ok(t.triangles.every((p) => area(p) > 0));
  assert.equal(triangulate([square(0, 10), square(2, 8)]).filledArea, 100);
  const mesh = extrude(t.triangles, t.boundaries, 0.2);
  assert.ok(mesh.every(Number.isFinite));
  assert.equal(mesh.length % 18, 0);
});
test('quadratic/cubic curves flatten with convergence and close without duplicates', () => {
  const c = [
    { type: 'M', x: 0, y: 0 },
    { type: 'Q', x1: 0, y1: 1, x: 1, y: 1 },
    { type: 'C', x1: 2, y1: 1, x2: 2, y2: 0, x: 1, y: 0 },
    { type: 'Z' },
  ];
  const coarse = flatten(c, 0.05);
  const fine = flatten(c, 0.001);
  assert.ok(fine[0].length > coarse[0].length);
  assert.notDeepEqual(fine[0][0], fine[0].at(-1));
  assert.ok(triangulate(fine).filledArea > 0);
  assert.throws(() => flatten(c, 0));
});
test('proper contour intersections rejected', () => {
  assert.throws(
    () =>
      triangulate([
        square(0, 4),
        [
          [2, -1],
          [5, -1],
          [5, 2],
          [2, 2],
        ],
      ]),
    /Intersecting/,
  );
});
test('malformed and WOFF2 fonts return explicit errors', async () => {
  for (const parser of ['typr', 'opentype']) {
    await assert.rejects(parseFont(new TextEncoder().encode('wOF2broken').buffer, parser), /WOFF2/);
    await assert.rejects(parseFont(new ArrayBuffer(8), parser), /header/);
  }
});
test('both parsers extract real TTF and cubic OTF outlines', async () => {
  for (const path of [
    '/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf',
    '/usr/share/fonts/opentype/tlwg/Loma.otf',
  ]) {
    const file = await readFile(path);
    const bytes = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    for (const parser of ['typr', 'opentype']) {
      const f = await parseFont(bytes, parser);
      assert.ok(f.units > 0);
      for (const char of ['B', 'O', 'Å', 'é']) {
        const glyph = f.glyph(char.codePointAt(0));
        assert.ok(glyph.id > 0, `${path} ${parser} ${char}`);
        const normalized = glyph.commands.map((c) =>
          Object.fromEntries(
            Object.entries(c).map(([k, v]) => [k, k === 'type' ? v : v / f.units]),
          ),
        );
        const contours = flatten(normalized, 0.001);
        const t = triangulate(contours);
        assert.ok(t.filledArea > 0);
        if (char === 'B' || char === 'O') assert.ok(t.holes > 0);
      }
    }
  }
});
test('touching/collinear/coincident contours and zero-area bowties are rejected', () => {
  assert.throws(
    () =>
      triangulate([
        square(0, 2),
        [
          [1, 0],
          [3, 0],
          [3, 2],
          [1, 2],
        ],
      ]),
    /Intersecting/,
  );
  assert.throws(() => triangulate([square(0, 2), square(0, 2).reverse()]), /Intersecting/);
  const bow = flatten(
    [
      { type: 'M', x: 0, y: 0 },
      { type: 'L', x: 2, y: 2 },
      { type: 'L', x: 0, y: 2 },
      { type: 'L', x: 2, y: 0 },
      { type: 'Z' },
    ],
    0.01,
  );
  assert.throws(() => triangulate(bow), /Intersecting/);
});
test('extruded hole is closed with outward face and wall normals', () => {
  const t = triangulate([square(0, 4), square(1, 3).reverse()]);
  const mesh = extrude(t.triangles, t.boundaries, 0.2);
  const edges = new Map();
  const point = (i) =>
    Array.from(mesh.slice(i, i + 3))
      .map((v) => v.toFixed(5))
      .join(',');
  for (let i = 0; i < mesh.length; i += 18) {
    const p = [i, i + 6, i + 12];
    for (let j = 0; j < 3; j++) {
      const a = point(p[j]);
      const b = point(p[(j + 1) % 3]);
      const key = [a, b].sort().join('|');
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    const a = Array.from(mesh.slice(i, i + 3));
    const b = Array.from(mesh.slice(i + 6, i + 9));
    const c = Array.from(mesh.slice(i + 12, i + 15));
    const u = b.map((v, k) => v - a[k]);
    const v = c.map((v, k) => v - a[k]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    assert.ok(cross.reduce((s, x, k) => s + x * mesh[i + 3 + k], 0) > 0);
  }
  assert.ok([...edges.values()].every((count) => count === 2));
});
test('WOFF decoding uses opentype and Typr reports its format limitation', async () => {
  const { toWoff } = await import('./fixtures.mjs');
  const ttf = await readFile('/usr/share/fonts/truetype/noto/NotoSansMono-Regular.ttf');
  const w = toWoff(ttf);
  const buffer = w.buffer.slice(w.byteOffset, w.byteOffset + w.byteLength);
  const font = await parseFont(buffer, 'opentype');
  assert.ok(font.glyph(79).commands.length > 0);
  await assert.rejects(parseFont(buffer, 'typr'), /Select opentype/);
});
