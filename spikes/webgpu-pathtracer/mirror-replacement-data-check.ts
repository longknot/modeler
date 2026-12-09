import assert from 'node:assert/strict';
import {
  installReplacementPlanes,
  installSpecularTargets,
  validateGuidedEstimator,
} from './mirror-replacement-data.js';
import { NORMAL_CONFIG_BYTES, normalDirections } from './normal-map-data.js';
const p = new Float32Array(72);
for (let v = 0; v < 6; v++)
  p.set(
    [
      ...([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ][v] ?? []),
      1,
      0,
      0,
      1,
      1,
      0.8,
      0.8,
      0.8,
      1,
    ],
    v * 12,
  );
const c = new Uint32Array(NORMAL_CONFIG_BYTES / 4);
const f = new Float32Array(c.buffer);
f.set(normalDirections(8), 12);
assert.equal(installReplacementPlanes(p, c), 1);
assert.equal(f[523], 1);
assert.equal(f[12 + 3 * 4 + 3], 0);
assert.equal(f[12 + 7 * 4 + 3], 1);
for (let i = 0; i < 128; i++)
  for (let j = 0; j < 3; j++) assert.equal(f[12 + i * 4 + j], normalDirections(8)[i * 4 + j]);
assert.throws(() => validateGuidedEstimator('bad'));
for (const mode of ['additive', 'replacement', 'connections']) validateGuidedEstimator(mode);
console.log('Replacement table, triangle bounds, preserved normals and strategy validation PASS');

const many = new Float32Array(65 * 36);
for (let t = 0; t < 65; t++) many.set(p.slice(0, 36), t * 36);
assert.equal(installReplacementPlanes(many, c), 0, 'Large mirror mesh falls back');
assert.equal(f[523], 0, 'Unsupported grouping clears coverage');

const mixed = new Float32Array(3 * 36);
mixed.set(p);
mixed.set([2, 3, 4, 0.75, 0, 0, 0, 3], 72);
assert.equal(installSpecularTargets(mixed, c), 2);
const ball = Array.from({ length: 8 }, (_, j) => f[12 + (8 + j) * 4 + 3]);
assert.deepEqual(ball, [2, 3, 4, -1, 0.75, 0, 0, 2]);
const crowd = new Float32Array(10 * 36);
for (let t = 0; t < 10; t++) crowd.set([t, 0, 0, 1, 0, 0, 0, 3], t * 36);
assert.equal(
  installSpecularTargets(crowd, c),
  8,
  'Bound target work; uncovered BALLs stay ordinary',
);
for (let i = 0; i < 128; i++)
  for (let j = 0; j < 3; j++) assert.equal(f[12 + i * 4 + j], normalDirections(8)[i * 4 + j]);
assert.equal(installSpecularTargets(new Float32Array(0), c), 0);
console.log('Typed plane/BALL targets, source IDs, cap and preserved normals PASS');
