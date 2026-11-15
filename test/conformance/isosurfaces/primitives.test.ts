import { describe, expect, it } from 'vitest';

import { primitiveField } from '../../../src/isosurfaces/index.js';
import { expectPrimitive } from './helpers.js';

describe('isosurface primitives', () => {
  it('[ISO-R001] implements the documented primitive values and inside signs', () => {
    const sphere = expectPrimitive('sphere');
    expect(sphere.valueAt(1, 0, 0)).toBeCloseTo(0, 12);
    expect(sphere.valueAt(0.5, 0, 0)).toBeCloseTo(0.75, 12);
    expect(sphere.valueAt(2, 0, 0)).toBeLessThan(0);

    const torus = expectPrimitive('torus');
    expect(torus.valueAt(2, 0, 0)).toBeCloseTo(1, 12);
    expect(torus.valueAt(0, 0, 0)).toBeCloseTo(-3, 12);

    const roundcube = expectPrimitive('roundcube');
    expect(roundcube.valueAt(0, 0, 0)).toBeCloseTo(0, 12);
    expect(roundcube.valueAt(0.5, 0, 0)).toBeCloseTo(0.1875, 12);

    const icosahedron = expectPrimitive('icosahedron');
    expect(icosahedron.valueAt(0, 0, 0)).toBeCloseTo(4, 12);
    expect(icosahedron.valueAt(5.1, 5.1, 5.1)).toBe(-1);

    const virus = expectPrimitive('virus');
    expect(virus.valueAt(0, 0, 0)).toBeCloseTo(1.245, 12);
    expect(virus.valueAt(1.1, 1.1, 1.1)).toBeLessThan(0);

    const gyroid = expectPrimitive('doubleGyroid');
    expect(gyroid.valueAt(0, 0, 0)).toBeCloseTo(-0.85, 12);
    expect(gyroid.valueAt(8, 8, 8)).toBeLessThan(-1);
  });

  it('[ISO-R001] exposes documented default bounds and resolutions', () => {
    const expected = {
      sphere: { min: -1.5, max: 1.5, resolution: [12, 12, 12] },
      torus: { min: -3.5, max: 3.5, resolution: [12, 12, 12] },
      roundcube: { min: -1.5, max: 1.5, resolution: [12, 12, 12] },
      icosahedron: { min: -5.1, max: 5.1, resolution: [12, 12, 12] },
      virus: { min: -1.2, max: 1.2, resolution: [16, 16, 16] },
      doubleGyroid: { min: -8.6, max: 8.6, resolution: [16, 16, 16] },
    } as const;
    for (const [name, value] of Object.entries(expected)) {
      const field = expectPrimitive(name as keyof typeof expected);
      expect(field.bounds.min).toEqual([value.min, value.min, value.min]);
      expect(field.bounds.max).toEqual([value.max, value.max, value.max]);
      expect(field.resolution).toEqual(value.resolution);
    }
  });

  it('[ISO-R001] rejects unknown primitive names', () => {
    const result = primitiveField('blob' as never);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('ISO-E001');
  });
});
