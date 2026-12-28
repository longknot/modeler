// A disconnected, closed right operand defeats every allowed ray for one
// fragment of the left operand, but leaves its adjacent fragment unambiguous.
import assert from 'node:assert/strict';
import { ready, run } from './control.mjs';
const { combineSolids, prepareSolid } = await import('../../src/geometry/solids/index.ts');
ready();

function tetrahedra(groups) {
  const positions = groups.flat();
  const indices = groups.flatMap((_, i) =>
    [0, 1, 3, 0, 2, 1, 0, 3, 2, 1, 2, 3].map((j) => 4 * i + j),
  );
  const result = prepareSolid({
    positions,
    indices,
    bones: indices.map(() => 0),
    sources: Array.from({ length: indices.length / 3 }, () => ({})),
  });
  assert(result.ok, JSON.stringify(result.diagnostics));
  return result.value;
}
// Second face has homogeneous interior sample (0,0,0,3).
const left = tetrahedra([
  [
    [0, -1, -1],
    [0, 2, -1],
    [0, -1, 2],
    [-1, 0, 0],
  ],
]);
for (const count of [63, 64]) {
  const right = tetrahedra(
    Array.from({ length: count }, (_, k) => {
      const z = k * k;
      return [
        [1, k, z],
        [1.125, k, z],
        [1, k + 0.125, z],
        [1, k, z + 0.125],
      ];
    }),
  );
  for (const mode of ['native', 'stars', 'regions', 'stream', 'guarded']) {
    const result = run(mode, () => combineSolids('intersect', left, right));
    if (count === 64 && (mode === 'native' || mode === 'guarded')) {
      assert(!result.ok);
      assert.deepEqual(result.diagnostics, [
        { code: 'GEO-E010', message: 'Ambiguous solid classification' },
      ]);
    } else {
      assert(result.ok, JSON.stringify(result.diagnostics));
      assert.equal(result.value.faces.length, 0);
    }
    console.log(count, mode, result.ok ? 'empty' : result.diagnostics[0].message);
  }
}
