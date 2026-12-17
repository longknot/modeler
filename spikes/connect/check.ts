import assert from 'node:assert/strict';
import { rotateVector } from '../../src/math/quaternions.js';
import { firstHit, prepare } from './connect.js';
import { examples } from './examples.js';

const model = prepare(examples['Crank slider']);
assert.equal(model.driver.frames.length, 49);
assert.equal(model.guide.frames.length, 2);
assert.equal(model.baked?.rate, 16);
assert.equal(model.baked?.frames.length, 49);
let maxReach = 0;
let maxBaked = 0;
let maxCircle = 0;
for (let i = 0; i <= 192; i++) {
  const { origin, hit, baked } = model.at(i / 64);
  assert.ok(hit && baked);
  const [x, y, z] = origin.position;
  const distance = ([a, b, c]: readonly [number, number, number]) =>
    Math.hypot(a - x, b - y, c - z);
  maxReach = Math.max(maxReach, Math.abs(distance(hit.frame.position) - 2.18));
  maxBaked = Math.max(maxBaked, Math.abs(distance(baked.position) - 2.18));
  maxCircle = Math.max(maxCircle, Math.abs(Math.hypot(x, y) - 0.56));
  if (i % 4 === 0) {
    const angle = (i * Math.PI) / 96;
    assert.ok(
      Math.abs(
        hit.frame.position[1] -
          (0.56 * Math.cos(angle) + Math.sqrt(2.18 ** 2 - (0.56 * Math.sin(angle)) ** 2)),
      ) < 1e-12,
    );
  }
}
assert.ok(maxReach < 1e-12 && maxBaked > 0 && maxCircle > 0);
const first = model.at(0.2);
model.at(2.7);
assert.deepEqual(model.at(0.2), first);

const two = prepare(examples['Two intersections']);
const endpoints = two.guide.frames;
const forward = firstHit([0, 0, 0], endpoints, 1);
const reverse = firstHit([0, 0, 0], [...endpoints].reverse(), 1);
assert.equal(forward?.frame.position[0], -1);
assert.equal(reverse?.frame.position[0], 1);
assert.equal(firstHit([0, 1, 0], endpoints, 1)?.fraction, 0.5);
assert.equal(firstHit([0, 0, 1.1], endpoints, 1), null);
assert.equal(firstHit([1, 0, 0], endpoints, 1)?.fraction, 0.5);
assert.equal(firstHit([3, 0, 0], endpoints, 1)?.fraction, 1);
assert.equal(firstHit([-3, 0, 0], endpoints, 1)?.fraction, 0);
assert.equal(firstHit([0, 0, 0], endpoints.slice(0, 1), 2)?.fraction, 0);
assert.ok(endpoints[0]);
assert.equal(firstHit([0, 0, 0], [endpoints[0], ...endpoints], 1)?.segment, 1);
const tilted = prepare(
  examples['Two intersections'].replace('x 2', 'z 2 rz 90').replace('x -2', 'z -2'),
);
const half = firstHit([0, 1, 0], tilted.guide.frames, 1);
assert.ok(half);
assert.ok(Math.abs(rotateVector(half.frame.orientation, [1, 0, 0])[0] - Math.SQRT1_2) < 1e-12);
assert.ok(prepare(examples['Curved guide']).baked);
const gap = prepare(examples['Missing reach']);
assert.ok(gap.at(0).hit && !gap.at(1.5).hit && !gap.baked);
assert.throws(() => prepare(examples['Crank slider'].replace('2.18', '-1')));
assert.throws(() => prepare(examples['Crank slider'].replace('GUIDE,', 'MISSING,')));
console.log({ maxReach, maxBaked, maxCircle });
const splines = prepare(examples['Two splines']);
assert.ok(splines.baked);
assert.equal(splines.baked.rate, 24);
assert.equal(splines.guide.rate, 12);
assert.equal(splines.duration, 4);
const backwards = prepare(examples['Two intersections'], true);
assert.ok((backwards.at(0).hit?.frame.position[0] ?? 0) > 0);
assert.ok((two.at(0).hit?.frame.position[0] ?? 0) < 0);
assert.equal(firstHit([0, 0, 0], endpoints, 0)?.fraction, 0.5);
assert.equal(firstHit([0, 0, 0], [], 1), null);

// Control experiment. The same driver also carries the crank orientation.
// Apply the pin offset after sampling this rotation instead of interpolating
// the precomputed pin positions along straight chords.
let maxHeightError = 0;
for (let i = 0; i <= 192; i++) {
  const { origin } = model.at(i / 64);
  const pin = rotateVector(origin.orientation, [0, 0.56, 0]);
  const hit = firstHit(pin, model.guide.frames, 2.18);
  assert.ok(hit);
  const angle = (i * Math.PI) / 96;
  const height = 0.56 * Math.cos(angle) + Math.sqrt(2.18 ** 2 - (0.56 * Math.sin(angle)) ** 2);
  maxHeightError = Math.max(maxHeightError, Math.abs(hit.frame.position[1] - height));
}
assert.ok(maxHeightError < 1e-12);
console.log({ maxHeightError });
