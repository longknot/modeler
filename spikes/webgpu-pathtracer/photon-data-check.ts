import assert from 'node:assert/strict';
import {
  buildPhotonCache,
  photonCellHash,
  photonFlux,
  photonTargets,
  validateCaustics,
} from './photon-data.js';
import { photonSource } from './photon-source.js';

const packed = new Float32Array(72);
packed.set([0, 0, 0, 1]);
packed[7] = 3;
packed.set([4, 0, 0, 0.5], 36);
packed[43] = 3;
const targets = photonTargets(packed, [0, 4, 0], 0.5);
assert.equal(targets.length, 2);
assert.ok((targets[0]?.probability ?? 0) > (targets[1]?.probability ?? 0));
assert.equal(targets.at(-1)?.cdf, 1);
assert.throws(() => photonTargets(packed, [0, 0, 0], 0.5));
photonFlux([2, 3, 4], 0, 0.4, 0.1, 0.2, 100).forEach((v, i) =>
  assert.ok(Math.abs(v - ([0.01, 0.015, 0.02][i] ?? 0)) < 1e-12),
);
photonFlux([2, 3, 4], 1, 0.5, 0.1, 0.2, 100).forEach((v, i) =>
  assert.ok(Math.abs(v - ([0.02, 0.03, 0.04][i] ?? 0)) < 1e-12),
);
const slots = new Float32Array(36);
slots.set([0, 0, 0, 0, 0, 1, 0, 1, 2, 3, 4, 0]);
slots.set([1, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0], 12); // two valid records, one invalid
const a = buildPhotonCache(slots, 0.2, 100);
const b = buildPhotonCache(slots, 0.2, 100);
assert.deepEqual(a.data, b.data);
assert.equal(a.count, 2);
assert.equal(a.data[3], 2);
assert.equal(a.data[5], 100);
assert.equal(a.data.length, (2 + a.buckets + 2 * 3) * 4);
assert.ok(a.buckets <= 32768);
assert.equal(buildPhotonCache(new Float32Array(12), 0.2, 100).count, 0);
assert.throws(() => validateCaustics('unknown', 65536, 0.2));
assert.throws(() => validateCaustics('photons', 262145, 0.2));
assert.throws(() => validateCaustics('photons', 65536, 0));
assert.throws(() => photonSource('missing hooks'));
console.log('photon CPU data/source checks PASS');

for (const x of [1.4, -1.4]) {
  const input = new Float32Array([x, 0, 0, 0, 0, 1, 0, 1, 1, 1, 1, 0]);
  const built = buildPhotonCache(input, 0.2, 1);
  const cell = Math.floor(Math.fround(Math.fround(x) * 5));
  assert.equal(
    built.data[(2 + photonCellHash(cell, 0, 0, built.buckets)) * 4 + 1],
    1,
    'Float32 cell boundary',
  );
}
