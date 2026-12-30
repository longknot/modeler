import { createHash } from 'node:crypto';
import { expect, it, vi } from 'vitest';
import { buildBvh } from '../../../src/render/pathtracer/bvh.js';

it('[RND-R256] matches full sorting on tied, ordered and irregular triangles', () => {
  const sort = vi.spyOn(Uint32Array.prototype, 'sort');
  const hashes = [];
  try {
    for (const mode of [0, 1, 2, 3]) {
      const points = new Float32Array(4099 * 12);
      for (let i = 0; i < 4099; i++) {
        const x = mode === 0 ? 0 : mode === 1 ? i : mode === 2 ? 4099 - i : (i * 709) % 307;
        const y = mode === 3 ? (i * i) % 151 : 0;
        const z = mode === 3 ? (i * 41) % 439 : 0;
        points.set([x, y, z, 1, x + 1, y, z, 1, x, y + 1, z, 1], i * 12);
      }
      const tree = buildBvh(points);
      hashes.push(
        createHash('sha256').update(new Uint8Array(tree.nodes)).update(tree.indices).digest('hex'),
      );
    }
    // Reference digests from the original full-sort builder (c19614b).
    expect(hashes).toEqual([
      '5027bd69f7be1597373df60290e5ee774754c511dde5b4f6b34450a0425fb048',
      'f4b1c071772f629be3794673ca130e6a399b45d689e47b50c90c0339188215d4',
      '786aed5100f61ec4b42f3e7c664b5a880be72a0ab36c7584ce78c00be747a663',
      '2667828e139f45c09b1e6bdc6bb0108e774cb051da45faa1ed064a01f5467065',
    ]);
    expect(sort.mock.calls.length).toBeLessThan(80);
  } finally {
    sort.mockRestore();
  }
});
