import assert from 'node:assert/strict';
import { fragmentWinding } from '../../src/geometry/solids/index.ts';
import { selectSide, sides } from './occupancy.mjs';

for (const [op, same, opposed] of [
  ['intersect', 1, 0],
  ['union', 1, 0],
  ['difference', 0, 1],
  ['xor', 0, 0],
]) {
  assert.equal(selectSide(op, sides(0, 'same')), same);
  assert.equal(selectSide(op, sides(0, 'opposite')), opposed);
  for (const input of [0, 1])
    for (const within of [false, true]) {
      const expected = op === 'xor' ? (within ? -1 : 1) : fragmentWinding(op, input, within);
      assert.equal(selectSide(op, sides(input, within)), expected);
    }
  for (const minus of [0, 1, 2, 3])
    for (const plus of [0, 1, 2, 3]) {
      const filled = (bits) =>
        ({
          intersect: bits === 3,
          union: bits !== 0,
          difference: bits === 1,
          xor: bits === 1 || bits === 2,
        })[op];
      assert.equal(selectSide(op, [minus, plus]), Number(filled(minus)) - Number(filled(plus)));
    }
}
assert.throws(() => selectSide('typo', [1, 0]), /operation/);
console.log('64 two-sided decisions, coincident normals and original transverse selection passed');
