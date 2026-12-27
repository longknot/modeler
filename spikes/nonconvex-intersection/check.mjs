import assert from 'node:assert/strict';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { cartesian, dot, normal, point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { auditShell, number } from '../tetra-section/section.mjs';
import { at, examples, fork } from './cases.mjs';
import { crossing, inside, intersect, operand, output } from './intersect.mjs';
const a = operand(fork);
assert.deepEqual(a.volume, [56n, 1n]);
assert.equal(inside(point([3, 4, 0]), a), false);
assert.equal(inside(point([1, 4, 0]), a), true);
assert.equal(inside(point([5, 4, 0]), a), true);
assert.equal(inside(point([3, 1, 0]), a), true);
assert.throws(() => operand(fork.replace('CLOSE CAP', 'CLOSE')), /edge/);
assert.throws(() => intersect(a, a), /coplanar/);
// The X ray from the middle hits the diagonal shared by two wall triangles.
assert.equal(inside(point([3, 3, 0]), a), false);
assert.throws(() => inside(point([0, 4, 0]), a), /boundary/);
const xy = [
  [0, 0, 0],
  [4, 0, 0],
  [0, 4, 0],
].map(point);
const yz = [
  [1, 0, -1],
  [1, 1, 2],
  [1, 4, -1],
].map(point);
assert.deepEqual(crossing(xy, yz), [
  [3n, 1n, 0n, 3n],
  [1n, 3n, 0n, 1n],
]);
const scenarios = [
  ...examples.map(([id, , source, expected]) => [id, source, expected]),
  ['one bar', at(0.5).replaceAll('y 2 }', 'y 1 }'), [12]],
  ['outside', at(7), []],
  ['inside gap', at(3).replaceAll('x -2', 'x 2.5').replaceAll('x 7', 'x 3.5'), []],
  [
    'contained',
    at(3)
      .replaceAll('x -2', 'x .5')
      .replaceAll('x 7', 'x 1.5')
      .replace('z -2', 'z -.5')
      .replace('z 5', 'z 1'),
    [2],
  ],
];
for (const [name, source, volumes] of scenarios) {
  const b = operand(source);
  const r = intersect(a, b);
  assert.deepEqual(
    r.parts.map((p) => p.volume),
    volumes.map((v) => [BigInt(v), 1n]),
    name,
  );
  assert.deepEqual(r.volume, [BigInt(volumes.reduce((x, y) => x + y, 0)), 1n]);
  const swapped = intersect(b, a);
  const keys = (m) => m.vertices.map((p) => p.join()).sort();
  assert.deepEqual(keys(swapped), keys(r));
  assert.deepEqual(swapped.volume, r.volume);
  assert.deepEqual(r, intersect(a, b));
  if (r.faces.length) {
    assert(r.rounded.ok && r.rounded.relativeError < 1e-6);
    const buffers = output(r);
    const expanded = adapt(buffers);
    assert.equal(expanded.vertices.length, r.vertices.length);
    const decoded = expanded.vertices.map(point);
    for (const part of r.parts) {
      const skin = part.skin.map((t) => expanded.faces[r.faces.indexOf(t)]);
      const { volume } = auditShell(decoded, skin, false);
      if (name === 'fork-cut') assert.deepEqual(volume, part.volume);
      assert(Math.abs(number(volume) - number(part.volume)) < 1e-6);
    }
    const bytes = exportGLB(buffers);
    const { issues } = await validator.validateBytes(bytes);
    assert.equal(issues.numWarnings + issues.numErrors, 0, JSON.stringify(issues.messages));
  }
  if (name === 'fork-cut') {
    assert.deepEqual([r.parts.length, r.loops], [2, 4]);
    assert.deepEqual(
      r.parts.map((p) => p.bounds),
      [
        [
          [0, 3, -1],
          [2, 5, 1],
        ],
        [
          [4, 3, -1],
          [6, 5, 1],
        ],
      ],
    );
    for (const [i, t] of r.faces.entries()) {
      const pts = t.map((j) => r.vertices[j]);
      const [x, y, z] = cartesian(pts[0]);
      const n = normal(...pts);
      const outward = [x - (x < 3 ? 1 : 5), y - 4, z];
      assert(
        dot(
          n,
          outward.map((v) => BigInt(Math.sign(v))),
        ) > 0n,
      );
      assert.equal(r.origins[i].input, n[1] ? 1 : 0);
    }
  }
  console.log(
    name,
    r.parts.length,
    'parts',
    number(r.volume),
    'volume',
    r.seams.length,
    'cuts',
    r.faces.length,
    'triangles',
  );
}
