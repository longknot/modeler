import assert from 'node:assert/strict';
import test from 'node:test';
import { LEGACY_MATERIAL_ID as legacy } from '../../src/materials/index.ts';
import { mappedMaterialVertices } from '../../src/render/webgpu-environment.ts';
import { layouts, pack } from './layouts.mjs';

const metal = {
  baseColor: [0.2, 0.3, 1],
  emission: [3, 0, 2],
  reflectivity: 0.1,
  metallicity: 0.9,
  glossiness: 0.7,
  transmission: 0.2,
  ior: 1.55,
};
const matte = { ...metal, glossiness: 0.05, emission: [0, 0, 0] };
test('[WGM-S001] recover all shading fields in vertex order with mixed, sparse and absent IDs', () => {
  const materials = Array(70001).fill(metal);
  materials[70000] = matte;
  const bones = new Uint16Array([0, 31, 65535, 1, 2, 3, 7, 6, 5, 0, 0, 0]);
  for (const g of [
    { bones },
    { bones, materials, materialIds: new Uint32Array([70000, legacy, 3, 70000]) },
  ]) {
    const expected = mappedMaterialVertices(g);
    for (const layout of layouts) {
      const { indices, attributes, table, triangles } = pack(g, layout);
      for (const [v, bone] of bones.entries()) {
        const packed = indices instanceof Uint16Array;
        assert.equal(indices[packed ? 2 * v : v], bone);
        const slot = packed ? indices[2 * v + 1] : (triangles?.[Math.floor(v / 3)] + 1) >>> 0;
        const row = table
          ? table.subarray(slot * 12, slot * 12 + 12)
          : attributes.subarray(v * 12, v * 12 + 12);
        assert.deepEqual(row, expected.subarray(v * 12, v * 12 + 12));
      }
      if (triangles && g.materialIds) assert.equal(triangles, g.materialIds);
      if (indices instanceof Uint16Array) assert.equal(table.length, g.materialIds ? 36 : 12);
    }
  }
});
test('[WGM-S001] packed slot zero is reserved and triangle addressing continues past 65535', () => {
  const geometry = (n) => ({
    materials: Array(n).fill(metal),
    bones: new Uint16Array((n + 1) * 3),
    materialIds: Uint32Array.from({ length: n + 1 }, (_, i) => (i ? i - 1 : legacy)),
  });
  const full = geometry(65535);
  const large = geometry(65536);
  for (const mode of ['vertex', 'fragment']) {
    const { indices } = pack(full, mode);
    assert.equal(indices[1], 0);
    assert.equal(indices.at(-1), 65535);
    assert.throws(() => pack(large, mode), /65535/);
  }
  assert.equal(pack(large, 'triangle').triangles.at(-1), 65535);
});
