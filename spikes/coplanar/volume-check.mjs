// Run with node --import tsx spikes/coplanar/volume-check.mjs
import assert from 'node:assert/strict';
import { corners, cross, dot } from '../../src/geometry/solids/exact.ts';
import { solidBuffers } from '../../src/geometry/solids/index.ts';
import { addFraction } from '../face-subdivision/sum.mjs';
import { combine, counterbore, solid } from './library.mjs';

// Independent reference using the original global origin and a sequential sum.
function reference({ vertices, faces }) {
  return faces.reduce(
    (sum, face) => {
      const [a, b, c] = corners(vertices, face);
      return addFraction(sum, [dot(a, cross(b, c)), 6n * a[3] * b[3] * c[3]]);
    },
    [0n, 1n],
  );
}

function measure(label, run) {
  const timings = [];
  let expected;
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    const result = run();
    const built = performance.now();
    const volume = result.volume;
    const read = performance.now();
    assert.equal(volume, result.volume);
    expected ??= reference(result);
    assert.deepEqual(volume, expected);
    if (!i) {
      const out = solidBuffers(result);
      console.log(
        label,
        result.faces.length,
        'faces',
        out.ok ? `${out.value.positions.length / 12} emitted` : out.diagnostics,
      );
    }
    timings.push({ operationMs: Math.round(built - start), exactReadMs: Math.round(read - built) });
  }
  console.table(timings);
}

measure('Stepped counterbore including preparation', () => combine('difference', ...counterbore()));
const ball = (pose) => solid(`startshape MAIN\nrule MAIN { BALL {${pose}} }`);
const first = ball('');
for (const pose of ['x .5', 'x .47 y .11 rz 17']) {
  const second = ball(pose);
  measure(`Prepared ball difference (${pose})`, () => combine('difference', first, second));
}
