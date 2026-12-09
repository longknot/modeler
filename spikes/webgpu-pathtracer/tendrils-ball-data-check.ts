import assert from 'node:assert/strict';
import { buildGeometry } from '../../src/geometry/index.js';
import { packRayScene } from './ball-geometry.js';
import { appendStudioMirrorBall } from './studio-ball.js';
const built = buildGeometry({
  irVersion: 1,
  commands: [
    {
      kind: 'ball',
      frame: {
        position: [0, 3, 0],
        orientation: [0, 0, 0, 1],
        scale: 0.1,
        color: [0.2, 0.7, 0.2, 0],
        weight: [0, 0, 0, 0],
        bone: 0,
      },
    },
  ],
});
assert.ok(built.ok);
const before = built.buffers.positions.slice();
const appended = appendStudioMirrorBall(built.buffers);
assert.deepEqual(built.buffers.positions, before, 'Append mutates input');
assert.equal(appended.primitives?.length, 2);
assert.equal(appended.primitives?.[1]?.firstTriangle, before.length / 12);
assert.equal(appended.primitives?.[1]?.center[1], appended.primitives?.[1]?.radius);
const scene = packRayScene(appended, Number.POSITIVE_INFINITY, true);
assert.equal(scene.balls, 2);
assert.equal(scene.meshTriangles, 0);
assert.equal(scene.packed.length, 72, 'Fallback included in analytic scene');
assert.equal(scene.packed[43], 3);
console.log('tendrils spherical studio append PASS');
