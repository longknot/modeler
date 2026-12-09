import assert from 'node:assert/strict';
import { planarMirrors, validatePlanarSamples } from './planar-mirrors.js';
import { planarSource } from './planar-source.js';
const triangle = (tag: number, color = 0.95) => [
  0,
  0,
  0,
  1,
  0,
  0,
  1,
  tag,
  color,
  color,
  color,
  0,
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  tag,
  color,
  color,
  color,
  0,
  0,
  1,
  0,
  1,
  0,
  0,
  1,
  tag,
  color,
  color,
  color,
  0,
];
const packed = new Float32Array([
  ...triangle(1),
  ...triangle(1),
  ...triangle(0),
  ...triangle(1),
  ...triangle(1, 0.8),
]);
const groups = planarMirrors(packed);
assert.equal(groups.length, 3);
assert.deepEqual(
  groups.map((m) => [m.first, m.last]),
  [
    [0, 1],
    [3, 3],
    [4, 4],
  ],
);
assert.throws(() => validatePlanarSamples(5));
assert.throws(() => planarSource('missing'));
const bent = new Float32Array([
  ...triangle(1),
  1,
  0,
  0,
  1,
  0,
  0,
  1,
  1,
  0.95,
  0.95,
  0.95,
  0,
  1,
  1,
  0.001,
  1,
  0,
  0,
  1,
  1,
  0.95,
  0.95,
  0.95,
  0,
  0,
  1,
  0,
  1,
  0,
  0,
  1,
  1,
  0.95,
  0.95,
  0.95,
  0,
]);
assert.equal(
  planarMirrors(bent).length,
  2,
  'shallow bent triangles must not share one mirror plane',
);

const many = Array.from({ length: 33 }, (_, i) =>
  triangle(1).map((v, j) => (j % 12 === 2 ? v + i : v)),
).flat();
assert.throws(() => planarMirrors(new Float32Array(many)), /32/);
console.log('planar data/source PASS');
