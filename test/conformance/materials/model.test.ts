import { describe, expect, it } from 'vitest';
import { resolveMaterial, validateMaterialPatch } from '../../../src/materials/index.js';
describe('material model', () => {
  it('[MAT-R001] resolves defaults and independent IOR overrides', () => {
    const m = resolveMaterial({}, [-1, 0.3, 2, 9]);
    expect(m).toEqual({
      model: 'surface-v1',
      baseColor: [0, 0.3, 1],
      glossiness: 0.5,
      metallicity: 0,
      transmission: 0,
      ior: 1.5,
      reflectivity: expect.closeTo(0.04),
      emission: [0, 0, 0],
    });
    expect(resolveMaterial({ ior: 2 }, [0, 0, 0, 0]).reflectivity).toBeCloseTo(1 / 9);
    expect(resolveMaterial({ ior: 2, reflectivity: 0.8 }, [0, 0, 0, 0]).reflectivity).toBe(0.8);
  });
  it('[MAT-R001] rejects invalid patches without coercion or clamping', () => {
    for (const patch of [
      { glossiness: 1.1 },
      { metallicity: -1 },
      { transmission: Number.NaN },
      { reflectivity: Number.POSITIVE_INFINITY },
      { ior: 0.9 },
      { emission: [1e39, 0, 0] },
      { baseColor: [0, 1] },
      { unknown: 0 },
    ])
      expect(() => validateMaterialPatch(patch)).toThrow();
    expect(validateMaterialPatch({ glossiness: 0.50000000001 }).glossiness).toBe(0.50000000001);
  });
});
