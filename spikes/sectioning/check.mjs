import assert from 'node:assert/strict';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
import { rotateVector } from '../../src/math/quaternions.ts';
import {
  area,
  cross,
  cut,
  dot,
  frame,
  lift,
  mesh,
  perimeter,
  project,
  ribs,
  samples,
  stack,
  sub,
} from './cuts.mjs';
import { compile, models } from './models.mjs';

function near(a, b, tol = 1e-6) {
  assert.ok(Math.abs(a - b) < tol, `${a} vs ${b}, tolerance ${tol}`);
}
const bodies = Object.fromEntries(
  Object.entries(models).map(([name, m]) => [name, mesh(compile(m.source()))]),
);
const section = (name, tilt = 0, z = 0) => cut(project(bodies[name], frame(tilt, 0)), z);
const sphere = section('Sphere');
assert.equal(sphere.loops.length, 1);
assert.equal(sphere.loops[0].length, 32);
near(sphere.area, 16 * Math.sin(Math.PI / 16));
near(sphere.area, Math.PI, 0.021);
assert.equal(section('Sphere', 0, 1).loops.length, 0);
assert.equal(section('Sphere', 15, 1.05).loops.length, 0);
for (const level of [0.1, 0.24, 0.63, 0.94])
  near(section('Sphere', 0, level).area, Math.PI * (1 - level ** 2), 0.052);
const horizontal = section('Torus');
assert.equal(horizontal.loops.length, 2);
assert.ok(area(horizontal.loops[0]) > 0 && area(horizontal.loops[1]) < 0);
near(horizontal.area, Math.PI * 4 * 0.34, 0.004);
const vertical = section('Torus', 90);
assert.equal(vertical.loops.length, 2);
for (const l of vertical.loops) near(area(l), Math.PI * 0.34 ** 2, 0.0016);
assert.equal(section('Torus', 90, 0.91).loops.length, 1);
assert.match(section('Torus', 90, 0.66).issue, /Branch/);
assert.equal(section('Linked rings').loops.length, 4);
const vase = bodies['Lathe vase'];
const belly = section('Lathe vase', 0, 0.83 - vase.center[1]);
near(belly.area, 48 * Math.sin(Math.PI / 48) * (0.86 ** 2 - 0.78 ** 2));
assert.equal(section('Lathe vase', 0, 0.08 - vase.center[1]).loops.length, 1);
assert.equal(section('Lathe vase', 90).loops.length, 1);
const terrain = bodies.Terrain;
assert.match(section('Terrain', 0, -0.18 - terrain.center[1]).issue, /coincides/);
const openTriangle = mesh([0, 1, 0, 1, 0, -1, 0, 1, 1, -1, 1, 1]);
assert.match(cut(project(openTriangle, frame(0, 0)), 0).issue, /Open/);
const square = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];
assert.deepEqual(
  samples(square, 4).map((s) => s.p),
  square,
);
assert.equal(perimeter(square), 4);

function verifyFrames(src, pr, selected, count) {
  const text = src.replace('// MARKERS', 'MARKERS');
  const ir = lowerProgram(parse(text).ast, text);
  const e = evaluate(ir.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
  const markers = e.stream.commands.filter((c) => c.kind === 'ball');
  const expected = selected.loops.flatMap((l) => samples(l, count));
  assert.equal(markers.length, expected.length);
  for (const [i, { frame: pose }] of markers.entries()) {
    const { p, x, y } = expected[i];
    const position = lift(pr.f, p, selected.level);
    near(Math.hypot(...sub(position, sub(pose.position, pr.mesh.center))), 0);
    for (const [axis, dir] of [
      [[1, 0, 0], x],
      [[0, 1, 0], y],
    ]) {
      const transformed = rotateVector(pose.orientation, axis);
      near(dot(transformed, lift(pr.f, dir, 0)), 1);
    }
  }
}
function verifyRibs(pr, slices) {
  const thickness = 0.035;
  const text = ribs(pr, slices, thickness, slices[3], 12);
  const buf = compile(text);
  const capArea = slices.map(() => 0);
  const levels = slices.map((s) => s.level);
  for (let i = 0; i < buf.length; i += 12) {
    const tri = [0, 4, 8].map((k) => sub(buf.slice(i + k, i + k + 3), pr.mesh.center));
    const z = tri.map((p) => dot(p, pr.f.n));
    for (const h of z) near(Math.min(...levels.map((l) => Math.abs(h - l))), thickness / 2);
    if (Math.max(...z) - Math.min(...z) > 1e-6) continue;
    const j = levels.findIndex((l) => Math.abs(z[0] - l - thickness / 2) < 1e-6);
    if (j >= 0) capArea[j] += Math.hypot(...cross(sub(tri[1], tri[0]), sub(tri[2], tri[0]))) / 2;
  }
  for (const [i, s] of slices.entries()) near(capArea[i], s.area, 2e-5);
  verifyFrames(text, pr, slices[3], 12);
}
let checked = 0;
for (const [name, body] of Object.entries(bodies)) {
  const m = models[name];
  const pr = project(body, frame(m.tilt, m.yaw));
  const layers = stack(pr, m.offset, 7, 11);
  assert.deepEqual(layers, stack(pr, m.offset, 7, 11));
  verifyRibs(pr, layers);
  console.log(
    name,
    layers.map((l) => l.loops.length).join('/'),
    'center area',
    layers[3].area.toFixed(5),
  );
  for (const [tilt, yaw] of [
    [0, 0],
    [90, 0],
    [32, 15],
    [90, 90],
    [64, 123],
    [0, 45],
    [4, -9],
    [90, 45],
    [45, 0],
    [90, -45],
  ]) {
    const plane = project(body, frame(tilt, yaw));
    for (const s of stack(plane, 0, 9, 10)) {
      assert.equal(s.issue, undefined, `${name} ${s.issue}`);
      if (s.loops.length) assert.ok(s.area > 0);
      near(
        s.caps.reduce((sum, t) => sum + Math.abs(area(t)), 0),
        s.area,
        1e-5,
      );
      for (const ring of s.loops)
        for (const p of ring) near(dot(lift(plane.f, p, s.level), plane.f.n), s.level);
      checked++;
    }
  }
}
console.log(checked, 'cuts passed. All default rib stacks and sample frames verified.');
