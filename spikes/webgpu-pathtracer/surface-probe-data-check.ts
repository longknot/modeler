import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBvh } from './bvh.js';
import {
  buildProbeData,
  probeFaces,
  selectProbeCut,
  validateProbeSettings,
} from './surface-probe-data.js';
import { probeSource } from './surface-probe-source.js';
const packed = new Float32Array(36 * 2);
const positions = new Float32Array(24);
const corners = [
  [-2, 0, -2],
  [2, 0, 2],
  [2, 0, -2],
  [-2, 0, -2],
  [-2, 0, 2],
  [2, 0, 2],
];
for (let i = 0; i < 6; i++) {
  const v = corners[i] as number[];
  positions.set([...v, 1], i * 4);
  packed.set([...v, 1, 0, 1, 0, 0, 0.6, 0.5, 0.4, 0], i * 12);
}
const bvh = buildBvh(positions);
const a = buildProbeData(packed, bvh, 64);
const b = buildProbeData(packed, bvh, 64);
assert.deepEqual(a.cache, b.cache);
assert.equal(a.count, 64);
assert.equal(a.cache[0], b.cache[0]);
assert.ok(a.radius > 0 && a.cache.byteLength < 1000000);
for (let i = 0; i < 64; i++) {
  const at = 16 + i * 16;
  assert.equal(a.cache[at + 1], 0);
  assert.equal(a.cache[at + 5], 1);
}
const selected = selectProbeCut(a, [0, 1, 0], [0, -1, 0], false);
assert.deepEqual([...selected].sort(), [0, 1]);
assert.equal(selectProbeCut(a, [0, 1, 0], [0, 1, 0], false).length, 0);
assert.deepEqual(probeFaces([0, 1, 0]).length, 5);
for (const count of [64, 256, 1024]) validateProbeSettings(count, true);
for (const count of [0, 1, 63, 4096]) assert.throws(() => validateProbeSettings(count, true));
assert.throws(() => validateProbeSettings(64, 'yes'));
const trace = readFileSync(new URL('trace.wgsl', import.meta.url), 'utf8');
assert.match(probeSource(trace), /probeIrradiance\(surface\)/);
assert.throws(() => probeSource('broken'), /hook changed/);
console.log(
  'PASS surface probe deterministic placement, grid, hemisphere cuts, settings/source hooks',
);

// A coherent eight-triangle patch collapses only in the far field.
const patchPositions: number[] = [];
for (let y = 0; y < 2; y++)
  for (let x = 0; x < 2; x++) {
    const a = x * 0.01;
    const b = y * 0.01;
    patchPositions.push(
      a,
      0,
      b,
      1,
      a + 0.01,
      0,
      b + 0.01,
      1,
      a + 0.01,
      0,
      b,
      1,
      a,
      0,
      b,
      1,
      a,
      0,
      b + 0.01,
      1,
      a + 0.01,
      0,
      b + 0.01,
      1,
    );
  }
const patchPacked = new Float32Array(patchPositions.length * 3);
for (let i = 0; i < patchPositions.length / 4; i++)
  patchPacked.set(
    [...patchPositions.slice(i * 4, i * 4 + 4), 0, 1, 0, 0, 0.5, 0.5, 0.5, 0],
    i * 12,
  );
const patch = buildProbeData(patchPacked, buildBvh(new Float32Array(patchPositions)), 64);
assert.ok(patch.proxyCount > 0);
assert.equal(selectProbeCut(patch, [0.01, 5, 0.01], [0, -1, 0], true).length, 1);
assert.equal(selectProbeCut(patch, [0.01, 5, 0.01], [0, -1, 0], false).length, 8);
assert.equal(selectProbeCut(patch, [0.01, 0.001, 0.01], [0, -1, 0], true).length, 8);
const mirrorOnly = patchPacked.slice();
for (let i = 7; i < mirrorOnly.length; i += 12) mirrorOnly[i] = 1;
const empty = buildProbeData(mirrorOnly, patch.bvh, 64);
assert.equal(empty.count, 0);
assert.ok(empty.cache.every(Number.isFinite));
assert.ok(empty.cache.byteLength < 5 * 1024 * 1024);
console.log('PASS near/far BVH cut, coherent cluster, mirror exclusion and empty-cache bounds');
const interleaved = patchPacked.slice();
for (let i = 0; i < 3; i++)
  for (let k = 0; k < 3; k++) {
    const at = i * 36 + k * 12;
    interleaved[at + 7] = 1;
    interleaved.set(i === 1 ? [0.2, 0.2, 0.2] : [0.95, 0.95, 0.95], at + 8);
  }
assert.equal(
  buildProbeData(interleaved, patch.bvh, 64).mirrorCount,
  3,
  'Interleaved mirror membership overlaps',
);
console.log('PASS interleaved mirror-material grouping');
