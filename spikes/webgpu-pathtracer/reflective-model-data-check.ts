import assert from 'node:assert/strict';
import { packRayScene } from './ball-geometry.js';
import { appendMirrorPanels } from './mirror-geometry.js';
import { planarMirrors } from './planar-mirrors.js';
import { applyReflectiveModel } from './scene-materials.js';
const input = {
  positions: new Float32Array([
    0, 1, 0, 1, 1, 1, 0, 1, 0, 2, 0, 1, -5, 0, -5, 1, 5, 0, 5, 1, 5, 0, -5, 1,
  ]),
  normals: new Float32Array(18).fill(0.25),
  colors: new Float32Array(24).fill(0.3),
  weights: new Float32Array(24).fill(0.1),
  bones: new Uint16Array(6),
};
const snapshot = structuredClone(input);
const panels = appendMirrorPanels(input, 2.5);
const scene = packRayScene(panels.buffers, panels.firstMirror);
const before = scene.packed.slice();
applyReflectiveModel(scene.packed, 1);
assert.deepEqual(input, snapshot, 'Source geometry mutated');
for (let i = 0; i < before.length; i++) {
  const lane = i % 12;
  const expected =
    i < 36 ? (lane === 7 ? 1 : lane >= 8 && lane < 11 ? Math.fround(0.95) : before[i]) : before[i];
  assert.equal(scene.packed[i], expected, `Unexpected change at${i}`);
}
assert.equal(scene.packed[43], 0, 'Diffuse room changed');
assert.equal(scene.packed[79], 1, 'Mirror panel lost');
const groups = planarMirrors(scene.packed, 2);
assert.equal(groups.length, 2);
assert.equal(groups[0]?.first, 2);
assert.equal(groups[1]?.first, 4);
assert.throws(() => planarMirrors(scene.packed, -1));
assert.throws(() => planarMirrors(scene.packed, 0.5));
assert.throws(() => planarMirrors(scene.packed, 7));
assert.throws(() => applyReflectiveModel(scene.packed, 7));
assert.throws(() => applyReflectiveModel(scene.packed, -1));
assert.equal(planarMirrors(scene.packed, 6).length, 0);
const analytic = before.slice();
analytic[43] = 3;
const untouched = analytic.slice();
assert.throws(() => applyReflectiveModel(analytic, 2), /triangles only/);
assert.deepEqual(analytic, untouched, 'Analytic rejection partially changed material');
assert.throws(() => applyReflectiveModel(scene.packed, 1.5));
console.log('reflective model range/panel grouping PASS');
