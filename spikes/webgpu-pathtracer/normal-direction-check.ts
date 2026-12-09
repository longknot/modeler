import assert from 'node:assert/strict';
import { decodeNormal24, encodeNormal24 } from './normal-direction.js';
for (const n of [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
])
  assert.deepEqual(decodeNormal24(encodeNormal24(n)), n, 'Axis normals exact');
assert.deepEqual(decodeNormal24(encodeNormal24([0, 0, 0])), [0, 0, 0]);
let worst = 0;
for (let i = 0; i < 1000; i++) {
  const z = (2 * (i + 0.5)) / 1000 - 1;
  const a = i * 2.399963229728653;
  const n = [Math.sqrt(1 - z * z) * Math.cos(a), Math.sqrt(1 - z * z) * Math.sin(a), z];
  const d = decodeNormal24(encodeNormal24(n));
  worst = Math.max(
    worst,
    Math.acos(
      Math.min(
        1,
        n.reduce((sum, v, j) => sum + v * (d[j] ?? 0), 0),
      ),
    ),
  );
}
assert.ok((worst * 180) / Math.PI < 0.07, 'Oct12 angular error under .07 degrees');
console.log(
  'Oct12 normals: exact axes, degenerate sentinel, deterministic direction sweep PASS',
  (worst * 180) / Math.PI,
);
