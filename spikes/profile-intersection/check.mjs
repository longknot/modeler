import assert from 'node:assert/strict';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
import { examples, extrude, profiles, source } from './model.mjs';
import { area, combine, inside, perimeter, sample, transform } from './planar.mjs';

const near = (x, y, e = 1e-8) => assert.ok(Math.abs(x - y) < e, `${x} differs from ${y}`);
const sum = (rings) => rings.reduce((s, l) => s + area(l), 0);
const shapes = profiles();
const shape = (p) => transform(shapes[p.shape], p);
const cases = Object.entries(examples).map(([name, [a, b, op = 'intersection']]) => [
  name,
  shape(a),
  shape(b),
  op,
]);
const run = (name, op) => {
  const [, first, second, defaultOp] = cases.find((c) => c[0] === name);
  return combine(first, second, op ?? defaultOp);
};
const lens = run('Two circles');
assert.equal(lens.hits.length, 2);
for (const hit of lens.hits) {
  assert.equal(hit.kind, 'crossing');
  near(hit.p[0], 0);
  near(Math.abs(hit.p[1]), Math.sqrt(0.75));
}
near(sum(lens.loops), (2 * Math.PI) / 3 - Math.sqrt(0.75), 0.002);
const [, A, B] = cases[0];
const swap = combine(B, A, 'intersection');
near(sum(swap.loops), sum(lens.loops));
const upper = (r) => r.hits.find((h) => h.p[1] > 0);
assert.ok(upper(lens).tangent[1] * upper(swap).tangent[1] < 0);
assert.deepEqual(lens, run('Two circles'));
assert.equal(run('Split ring').loops.length, 2);
assert.equal(run('Offset hole').loops.filter((l) => area(l) < 0).length, 1);
const tangent = run('Tangent circles');
assert.equal(tangent.hits.length, 1);
assert.equal(tangent.hits[0].kind, 'touch');
assert.equal(tangent.loops.length, 0);
assert.match(run('Tangent circles', 'union').issue, /touch/);
assert.equal(run('Shared edge').shared.length, 1);
assert.equal(run('Shared edge', 'intersection').loops.length, 0);
assert.equal(run('Coincident rings', 'difference').loops.length, 0);
assert.equal(run('Coincident rings').hits.length, 0);
const rect = shapes.Rectangle;
const shifted = transform(rect, { angle: 0, x: 1, y: 0, scale: 1 });
for (const [op, size] of [
  ['intersection', 1.3],
  ['difference', 1.3],
  ['union', 3.9],
]) {
  const clipped = combine(rect, shifted, op);
  near(sum(clipped.loops), size);
  assert.equal(clipped.shared.length, 2);
}
const disjoint = transform(rect, { angle: 0, x: 3, y: 0, scale: 1 });
assert.equal(combine(rect, disjoint, 'union').loops.length, 2);
assert.equal(combine(rect, disjoint, 'intersection').loops.length, 0);
assert.deepEqual(
  sample(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    4,
  ).map((s) => s.p),
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
);
// Check that the ordinary MDG sweep actually caps each region and leaves holes empty.
function capArea(buf, depth) {
  let total = 0;
  for (let i = 0; i < buf.length; i += 12) {
    if ([2, 6, 10].every((k) => Math.abs(buf[i + k] - depth) < 1e-6)) {
      const tri = [0, 4, 8].map((k) => [buf[i + k], buf[i + k + 1]]);
      total += Math.abs(area(tri));
    }
  }
  return total;
}
let exportsChecked = 0;
for (const [name, a, b, op] of cases) {
  const r = combine(a, b, op);
  if (!r.loops.length) continue;
  const depth = 0.65;
  const sites = r.loops.flatMap((l) => sample(l, 12));
  const buf = extrude(source(r, depth));
  near(capArea(buf, depth), sum(r.loops), 1e-6);
  const text = source(r, depth, sites);
  const markers = extrude(text);
  assert.ok(markers.length > buf.length);
  const ir = lowerProgram(parse(text).ast, text);
  const e = evaluate(ir.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
  const balls = e.stream.commands.filter((c) => c.kind === 'ball');
  assert.equal(balls.length, sites.length);
  for (const [i, { frame }] of balls.entries()) {
    const { p, tangent } = sites[i];
    near(frame.position[0], p[0]);
    near(frame.position[1], p[1]);
    near(frame.position[2], depth);
    const [, , z, w] = frame.orientation;
    near(1 - 2 * z * z, tangent[0]);
    near(2 * z * w, tangent[1]);
  }
  console.log(
    name,
    r.loops.length,
    'loops, area',
    sum(r.loops).toFixed(6),
    buf.length / 12,
    'triangles',
  );
  exportsChecked++;
}
assert.equal(exportsChecked, 7);
let total = 0;
for (const [i, a] of Object.values(shapes).entries())
  for (const [j, base] of Object.values(shapes).entries()) {
    for (const t of [0, 1, 2, 3, 4]) {
      const b = transform(base, {
        x: 0.18 + t * 0.29,
        y: 0.16 * j - 0.24,
        angle: 13 + t * 17 + i,
        scale: 0.76 + t * 0.09,
      });
      const [meet, join, cut] = ['intersection', 'union', 'difference'].map((op) =>
        combine(a, b, op),
      );
      for (const result of [meet, join, cut]) {
        assert.equal(result.issue, null);
        for (const l of result.loops) assert.ok(perimeter(l) > 0);
      }
      near(sum(meet.loops) + sum(cut.loops), sum(a));
      near(sum(meet.loops) + sum(join.loops), sum(a) + sum(b));
      near(sum(meet.loops), sum(combine(b, a, 'intersection').loops));
      for (let k = 0; k < 37; k++) {
        const p = [Math.sin(k * 57 + 1) * 1.5, Math.cos(k * 26 + 2) * 1.1];
        const u = inside(a, p);
        const v = inside(b, p);
        assert.equal(inside(meet.loops, p), u && v);
        assert.equal(inside(join.loops, p), u || v);
        assert.equal(inside(cut.loops, p), u && !v);
      }
      total++;
    }
  }
console.log(total, 'shape pairs passed area, reversal and occupancy checks');
