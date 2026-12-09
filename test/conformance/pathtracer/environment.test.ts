import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { validateTracerOptions } from '../../../src/render/pathtracer/backend.js';

const map = () => ({ width: 2, height: 1, pixels: new Float32Array([1, 2, 3, 4, 5, 6]) });

it('[RND-R125] snapshots bounded linear maps and normalizes rotation before GPU acquisition', () => {
  const input = { ...map(), intensity: 2, rotation: 9 * Math.PI };
  const accepted = validateTracerOptions({ environmentMap: input });
  expect(accepted.environmentMap).toMatchObject({ width: 2, height: 1, intensity: 2 });
  expect(accepted.environmentMap?.rotation).toBeCloseTo(Math.PI);
  input.pixels.fill(0);
  input.intensity = 0;
  expect(Array.from(accepted.environmentMap?.pixels ?? [])).toEqual([1, 2, 3, 4, 5, 6]);
  expect(accepted.environmentMap?.intensity).toBe(2);
  expect(validateTracerOptions().environmentMap).toBeUndefined();
  expect(validateTracerOptions().environment).toEqual([0, 0, 0]);
  expect(
    validateTracerOptions({ environmentMap: { ...map(), intensity: 0 } }).environmentMap?.intensity,
  ).toBe(0);
});

it('[RND-R125] rejects invalid map shapes and radiometry with RND-E008', () => {
  for (const input of [
    null,
    [],
    {},
    { ...map(), width: 0 },
    { ...map(), height: 1.5 },
    { ...map(), width: 4097 },
    { ...map(), width: 4096, height: 4096 },
    { ...map(), pixels: [1, 2, 3, 4, 5, 6] },
    { ...map(), pixels: new Float32Array(3) },
    ...[-1, Number.NaN, Number.POSITIVE_INFINITY, 1000001].map((v) => ({
      ...map(),
      pixels: new Float32Array([v, 0, 0, 0, 0, 0]),
    })),
    ...[-1, 1001, Number.NaN, null].map((intensity) => ({ ...map(), intensity })),
    { ...map(), rotation: Number.POSITIVE_INFINITY },
    { ...map(), rotation: null },
    { ...map(), mystery: true },
  ])
    expect(() => validateTracerOptions({ environmentMap: input } as never)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R126] [RND-R127] samples HDR directions and renders deterministic lit, reflected and refracted environments with owned GPU lifetime',
  async () => {
    const result = await promisify(execFile)(process.execPath, ['scripts/environment-browser.mjs']);
    expect(result.stdout).toContain('PASS environment maps');
  },
  180000,
);
