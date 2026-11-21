import assert from 'node:assert/strict';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import { appendMirrorPanels, packTriangles } from './mirror-geometry.js';
const input: GeometryBuffers = {
  positions: new Float32Array([-1, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]),
  normals: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
  colors: new Float32Array([1, 0, 0, 0.3, 0, 1, 0, 0.5, 0, 0, 1, 0.7]),
  weights: new Float32Array(12).fill(0.4),
  bones: new Uint16Array(3),
};
const snapshot = structuredClone(input);
const { buffers, firstMirror } = appendMirrorPanels(input);
assert.equal(firstMirror, 1);
assert.equal(buffers.positions.length, 5 * 12);
for (const key of ['positions', 'normals', 'colors', 'weights', 'bones'] as const) {
  assert.deepEqual(input[key], snapshot[key], `preserve input ${key}`);
  assert.deepEqual(buffers[key].slice(0, input[key].length), input[key]);
}
const diffuse = packTriangles(input);
for (let v = 0; v < 3; v++) {
  assert.equal(diffuse[v * 12 + 7], 0);
  assert.equal(diffuse[v * 12 + 11], input.colors[v * 4 + 3]);
}
const packed = packTriangles(buffers, firstMirror);
for (let vertex = 0; vertex < 15; vertex++) {
  assert.equal(packed[vertex * 12 + 7], Number(vertex >= 3));
  assert.deepEqual(
    packed.slice(vertex * 12, vertex * 12 + 4),
    buffers.positions.slice(vertex * 4, vertex * 4 + 4),
  );
}
for (let tri = firstMirror; tri < 5; tri++) {
  const at = tri * 12;
  const p = buffers.positions;
  const a = [
    (p[at + 4] as number) - (p[at] as number),
    (p[at + 5] as number) - (p[at + 1] as number),
    (p[at + 6] as number) - (p[at + 2] as number),
  ];
  const b = [
    (p[at + 8] as number) - (p[at] as number),
    (p[at + 9] as number) - (p[at + 1] as number),
    (p[at + 10] as number) - (p[at + 2] as number),
  ];
  const cross = [
    (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
    (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
    (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
  ];
  assert.ok(Math.hypot(...cross) > 0, 'finite panel area');
  const n = buffers.normals.subarray(tri * 9, tri * 9 + 3);
  assert.ok(
    cross.reduce((sum, v, k) => sum + v * (n[k] as number), 0) > 0,
    'panel winding matches normal',
  );
}
assert.deepEqual(appendMirrorPanels(input), { buffers, firstMirror }, 'deterministic geometry');
const studio = appendMirrorPanels(input, 2.5);
assert.equal(studio.firstMirror, firstMirror);
for (let vertex = 3; vertex < 15; vertex++) {
  const offset = vertex * 4;
  if (vertex < 9) {
    assert.ok(Math.abs((studio.buffers.positions[offset + 1] as number) + 0.005) < 1e-7);
    assert.equal(studio.buffers.normals[vertex * 3 + 1], 1);
  } else {
    assert.ok(Math.abs((studio.buffers.positions[offset + 2] as number) - 2.485) < 1e-6);
    assert.equal(studio.buffers.normals[vertex * 3 + 2], -1);
  }
}
assert.deepEqual(input, snapshot, 'studio panels preserve source');
console.log('PASS: mirror panels, explicit tags, winding, packing and preserved input channels');
