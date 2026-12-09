import assert from 'node:assert/strict';
import { buildBvh } from './bvh.js';
import { buildHemisphereGeometry } from './hemisphere-data.js';
const packed = new Float32Array(36 * 32);
const positions = new Float32Array(12 * 32);
for (let t = 0; t < 32; t++)
  for (let v = 0; v < 3; v++) {
    const point = [v === 1 ? 0.1 : 0, v === 2 ? 0.1 : 0, 0];
    packed.set([...point, 1, Math.sqrt(0.75), 0, 0.5, 0, 0.4, 0.5, 0.6, 0], t * 36 + v * 12);
    positions.set([...point, 1], t * 12 + v * 4);
  }
const bvh = buildBvh(positions);
const off = await buildHemisphereGeometry(packed, bvh, 'patches', 0.4);
const on = await buildHemisphereGeometry(packed, bvh, 'patches', 0.4, () => true, true);
assert.ok(off && on);
assert.deepEqual(off.patches, on.patches);
assert.equal(on.samples.length, (on.patches.length / 60) * 48);
const again = await buildHemisphereGeometry(packed, bvh, 'patches', 0.4, () => true, true);
assert.deepEqual(on.samples, again?.samples);
for (let i = 0; i < on.samples.length; i += 12) {
  assert.equal(on.samples[i + 3], 0.25);
  assert.ok(Math.abs(Math.hypot(...on.samples.slice(i + 4, i + 7)) - 1) < 1e-6);
  assert.equal(on.samples[i + 2], 0);
  assert.ok(Math.abs((on.samples[i + 6] ?? 0) - 0.5) < 1e-6);
}
for (let t = 0; t < 32; t++)
  for (let v = 0; v < 3; v++) packed.fill(0, t * 36 + v * 12 + 4, t * 36 + v * 12 + 7);
const zero = await buildHemisphereGeometry(packed, bvh, 'patches', 0.4, () => true, true);
assert.ok(zero);
assert.equal(zero.samples[6], 1);
console.log('original lighting geometry/provenance/normal checks PASS');
const single = packed.slice(0, 36);
single.set([0, 0, 1], 4);
single.set([Math.sqrt(0.75), 0, 0.5], 16);
single.set([0, Math.sqrt(0.75), 0.5], 28);
const singleBvh = buildBvh(positions.slice(0, 12));
const smooth = await buildHemisphereGeometry(single, singleBvh, 'patches', 0.4, () => true, true);
assert.ok(smooth);
for (let i = 0; i < smooth.samples.length; i += 12) {
  const x = (smooth.samples[i] ?? 0) / 0.1;
  const y = (smooth.samples[i + 1] ?? 0) / 0.1;
  const expected = [x * Math.sqrt(0.75), y * Math.sqrt(0.75), 1 - 0.5 * (x + y)];
  const length = Math.hypot(...expected);
  for (let j = 0; j < 3; j++)
    assert.ok(Math.abs((smooth.samples[i + 4 + j] ?? 0) - (expected[j] ?? 0) / length) < 1e-6);
}
const ball = new Float32Array(36);
ball.set([2, 0, 0, 0.25]);
ball[7] = 2;
ball.set([0.4, 0.5, 0.6], 8);
const ballBvh = buildBvh(
  new Float32Array([1.75, -0.25, -0.25, 1, 2.25, 0.25, 0.25, 1, 2, 0, 0, 1]),
);
const sphere = await buildHemisphereGeometry(ball, ballBvh, 'patches', 0.4, () => true, true);
assert.ok(sphere);
for (let i = 0; i < sphere.samples.length; i += 12) {
  const v = [(sphere.samples[i] ?? 0) - 2, sphere.samples[i + 1] ?? 0, sphere.samples[i + 2] ?? 0];
  assert.ok(Math.abs(Math.hypot(...v) - 0.25) < 1e-6);
  for (let j = 0; j < 3; j++)
    assert.ok(Math.abs((sphere.samples[i + 4 + j] ?? 0) - (v[j] ?? 0) / 0.25) < 1e-6);
}
let calls = 0;
assert.equal(
  await buildHemisphereGeometry(packed, bvh, 'patches', 0.4, () => ++calls < 3, true),
  null,
);
console.log('original interpolated normals/BALL/cancel checks PASS');
