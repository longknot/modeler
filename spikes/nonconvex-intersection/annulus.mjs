import assert from 'node:assert/strict';
import { turn } from '../../src/geometry/clipping/rational.ts';
import { addFraction } from '../face-subdivision/sum.mjs';
import { cycle, key, normal } from '../folded-seam/fold.mjs';

// The plane is y = (height + slope*x)/8. Project onto XZ. The center
// must be in the opening. The viewer also tests the exported cross-section.
export function checkRing({ vertices, faces, origins, seams, loops }, height, slope, top) {
  assert.equal(loops, 2);
  const ring = faces.filter((_, i) => origins[i].input === 1);
  assert.equal(ring.length, seams.length);
  const rim = new Set(seams.map(([a, b]) => key(a, b)));
  const seen = new Set();
  const axis = { x: 0n, y: 0n, w: 1n };
  for (const t of ring) {
    const xyz = t.map((i) => vertices[i]);
    const n = normal(...xyz);
    assert(top ? n[1] < 0n : n[1] > 0n);
    for (const [x, y, , w] of xyz) assert.equal(8n * y, BigInt(height) * w + BigInt(slope) * x);
    const pts = xyz.map(([x, , y, w]) => ({ x, y, w }));
    assert(
      cycle(pts).some(([a, b]) => turn(a, b, axis) === (top ? -1 : 1)),
      'cap covers axis',
    );
    for (const [a, b] of cycle(t)) {
      const k = key(a, b);
      if (!seen.delete(k)) seen.add(k);
    }
  }
  assert.deepEqual(seen, rim);
}
export function checkComplement(a, b, vase) {
  assert.deepEqual(addFraction(a.volume, b.volume), vase.volume);
  const edges = (r) =>
    r.seams
      .map((pair) =>
        pair
          .map((i) => r.vertices[i].join())
          .sort()
          .join('/'),
      )
      .sort();
  assert.deepEqual(edges(a), edges(b));
  assert.deepEqual([a.parts[0].genus, b.parts[0].genus], [0, 1]);
}
