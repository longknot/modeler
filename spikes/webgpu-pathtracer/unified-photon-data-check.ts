import assert from 'node:assert/strict';
import { buildGeometry } from '../../src/geometry/index.js';
import { packRayScene } from './ball-geometry.js';
import { appendMirrorPanels } from './mirror-geometry.js';
import { photonTargets, validateCaustics } from './photon-data.js';
import { appendStudioMirrorBall } from './studio-ball.js';
const planar = (z = 0, tag = 1) => [
  -1,
  -1,
  z,
  1,
  0,
  0,
  1,
  tag,
  0.5,
  0.6,
  0.7,
  0,
  1,
  -1,
  z,
  1,
  0,
  0,
  1,
  tag,
  0.5,
  0.6,
  0.7,
  0,
  0,
  1,
  z,
  1,
  0,
  0,
  1,
  tag,
  0.5,
  0.6,
  0.7,
  0,
];
const mirror = new Float32Array(planar());
assert.equal(photonTargets(mirror, [0, 0, 4], 0).length, 0);
assert.equal(photonTargets(mirror, [0, 0, 4], 0, true).length, 1);
assert.equal(photonTargets(mirror, [0, 0, 4], 0, true)[0]?.probability, 1);
assert.throws(() => photonTargets(mirror, [0, 0, 0], 0, true), /overlap/);
assert.throws(() => photonTargets(mirror, [0, 0, 0.2], 0.3, true), /overlap/);
assert.equal(
  photonTargets(mirror, [4, 0, 0], 0, true).length,
  1,
  'Edge-on outside finite triangle should be allowed',
);
const zero = new Float32Array(36);
zero[7] = 1;
assert.equal(photonTargets(zero, [0, 0, 4], 0, true).length, 0);
const crowded = new Float32Array(Array.from({ length: 257 }, () => planar()).flat());
assert.throws(() => photonTargets(crowded, [0, 0, 4], 0, true), /256/);
for (const mode of ['unified-paths', 'unified-photons', 'unified-path-only', 'unified-photon-only'])
  validateCaustics(mode, 65536, 0.1);
const built = buildGeometry({
  irVersion: 1,
  commands: [
    {
      kind: 'ball',
      frame: {
        position: [0, 3, 0],
        orientation: [0, 0, 0, 1],
        scale: 0.1,
        color: [0.3, 0.7, 0.2, 0],
        weight: [0, 0, 0, 0],
        bone: 0,
      },
    },
  ],
});
assert.ok(built.ok);
const appended = appendMirrorPanels(appendStudioMirrorBall(built.buffers), 2.5);
const scene = packRayScene(appended.buffers, appended.firstMirror, true);
assert.equal(scene.balls, 2);
assert.equal(scene.meshTriangles, 4);
assert.equal(
  Array.from(scene.packed).filter((v, i) => i % 36 === 7 && v === 1).length,
  4,
  'Planar tags lost',
);
const targets = photonTargets(scene.packed, [-3, 7, -4], 0.5, true);
assert.equal(targets.length, 6);
assert.equal(targets.at(-1)?.cdf, 1);
assert.ok(targets.every((t) => t.probability > 0));
assert.ok(Math.abs(targets.reduce((sum, t) => sum + t.probability, 0) - 1) < 1e-7);
console.log('Unified photon target/geometry checks PASS');
