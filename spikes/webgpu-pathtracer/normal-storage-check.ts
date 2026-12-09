import assert from 'node:assert/strict';
import { normalDirections } from './normal-map-data.js';
import { packNormalCache, validateNormalStorage } from './normal-storage.js';
for (const size of [4, 8]) {
  const bins = 2 * size * size;
  // One cluster: bounds2vec4, primitive lookup1vec4, dense cells.
  const dense = new Float32Array((3 + bins) * 4);
  const config = new Uint32Array(12 + 128 * 4);
  config.set([size, 1, 1, 0, 0, 2, 3, 0, 0, 0, 4, 0]);
  new Float32Array(config.buffer).set(normalDirections(size), 12);
  new Uint32Array(dense.buffer)[8] = 0;
  const values = [
    { bin: 0, a: 2, c: [0, 0, 0] },
    { bin: 3, a: 0.5, c: [0.0001, 2, 32] },
    { bin: bins - 1, a: 3, c: [4, 0.25, 1] },
  ];
  for (const { bin, a, c } of values) dense.set([...c.map((v) => v * a), a], (3 + bin) * 4);
  for (const storage of ['dense', 'float', 'rgb8'] as const) {
    const p = packNormalCache(dense, config, storage);
    assert.equal(p.occupiedBins, 3);
    assert.equal(p.totalBins, bins);
    assert.deepEqual(packNormalCache(dense, config, storage).data, p.data);
    if (storage === 'dense') {
      assert.deepEqual(p.data, new Uint32Array(dense.buffer));
      continue;
    }
    const f = new Float32Array(p.data.buffer);
    const start = p.data[12] ?? 0;
    const count = p.data[13];
    assert.equal(count, 3);
    assert.equal(f[14], 5.5);
    assert.equal(p.data.byteLength, Math.ceil((16 + 3 * (storage === 'float' ? 5 : 2)) / 4) * 16);
    assert.ok(p.data.byteLength < dense.byteLength, 'Sparse payload shrinks');
    values.forEach(({ bin, a, c }, i) => {
      const at = start + i * (storage === 'float' ? 5 : 2);
      if (storage === 'float') {
        assert.equal(p.data[at + 4], bin);
        assert.equal(f[at + 3], a);
        c.forEach((_, j) => assert.equal(f[at + j], dense[(3 + bin) * 4 + j]));
      } else {
        const word = p.data[at] ?? 0;
        assert.equal(word >>> 24, bin);
        assert.equal(f[at + 1], a);
        c.forEach((v, j) => {
          const q = (word >>> (8 * j)) & 255;
          const restored = (f[15] ?? 0) * (q / 255) ** 2;
          assert.ok(
            Math.abs(restored - v) <= (f[15] ?? 0) / 255 + 1e-5,
            'HDR quantization error bound',
          );
        });
        if (bin === 0) assert.equal(word & 0xffffff, 0, 'Keep dark occupied bin');
      }
    });
  }
  const black = dense.slice();
  for (let i = 0; i < bins; i++) black.fill(0, (3 + i) * 4, (3 + i) * 4 + 3);
  assert.equal(new Float32Array(packNormalCache(black, config, 'rgb8').data.buffer)[15], 0);
  assert.throws(() => packNormalCache(dense, config, 'rgb8', 16), /budget/);
  assert.throws(() => validateNormalStorage('bad'));
}

for (const value of [Number.POSITIVE_INFINITY, Number.NaN, -1]) {
  const dense = new Float32Array(140);
  dense[15] = 1;
  dense[12] = value;
  const config = new Uint32Array(524);
  config.set([4, 1, 1, 0, 0, 2, 3]);
  assert.throws(() => packNormalCache(dense, config, 'rgb8'), /Invalid/);
}

{
  const dense = new Float32Array(140);
  dense[15] = 1e-30;
  dense[12] = 1e30;
  const config = new Uint32Array(524);
  config.set([4, 1, 1, 0, 0, 2, 3]);
  assert.throws(
    () => packNormalCache(dense, config, 'rgb8'),
    /Nonfinite/,
    'Finite radiance sum may still overflow mean scale',
  );
}
console.log('Normal sparse/HDR packing, order, dark area, sizes, budgets and error bounds PASS');
