import { expect, it } from 'vitest';
import { validateGlass } from '../../../src/render/pathtracer/dielectric.js';
import { buildReflectionTargets } from '../../../src/render/pathtracer/reflection-targets.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';

const material = {
  model: 'surface-v1' as const,
  baseColor: [1, 1, 1] as const,
  emission: [0, 0, 0] as const,
  reflectivity: 0.04,
  metallicity: 0,
  transmission: 1,
  ior: 1.5,
  glossiness: 1,
};

it('[RND-R099] packs glass without mutating inputs and rejects unsupported surfaces', () => {
  const g = { ...geometryBuffers(), materials: [material], materialIds: new Uint32Array([0]) };
  const before = structuredClone(g);
  expect([...packScene(g).materials.slice(8, 12)]).toEqual([1, 1, 1.5, 0]);
  expect(g).toEqual(before);
  for (const patch of [{ glossiness: 0.5 }, { metallicity: 1 }, { ior: 5 }])
    expect(() => packScene({ ...g, materials: [{ ...material, ...patch }] })).toThrowError(
      expect.objectContaining({ code: 'RND-E006' }),
    );
  expect([
    ...packScene({ ...g, materials: [{ ...material, transmission: 0 }] }).materials.slice(9, 12),
  ]).toEqual([0, 0, 0]);
});

it('[RND-R101] rejects unsupported glass cache combinations while allowing opaque scenes', () => {
  for (const mode of ['photon', 'normal-maps'] as const) {
    expect(() => validateGlass([material], mode)).toThrowError(
      expect.objectContaining({ code: 'RND-E006' }),
    );
    expect(() => validateGlass([{ ...material, transmission: 0 }], mode)).not.toThrow();
  }
  expect(() => validateGlass([material], 'ordinary')).not.toThrow();
  expect(() => validateGlass([material], 'targets')).not.toThrow();
});

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R100] [RND-R102] verifies GPU dielectric probes and real closed-object transmission',
  async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const result = await promisify(execFile)(process.execPath, ['scripts/refraction-browser.mjs']);
    expect(result.stdout).toContain('PASS [RND-R100]');
  },
  180000,
);

it('[RND-R103] admits targeted glass while registering only opaque mirrors', () => {
  const g = geometryBuffers(6);
  g.positions.set([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 2, 1, 1, 0, 2, 1, 0, 1, 2, 1]);
  const input = {
    ...g,
    materials: [material, { ...material, transmission: 0, reflectivity: 1 }],
    materialIds: new Uint32Array([0, 1]),
  };
  expect(() => validateGlass(input.materials, 'targets')).not.toThrow();
  const cache = buildReflectionTargets(packScene(input), input, [IDENTITY]);
  expect(cache.targets).toBe(1);
  const offset = (cache.data[1] ?? 0) * 4;
  expect(cache.data[offset]).toBe(0);
  expect(cache.data[offset + 1]).toBe(1);
});

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R103] preserves ordinary glass segments beside targeted opaque mirrors on GPU',
  async () => {
    const { execFile } = await import('node:child_process');
    const { promisify } = await import('node:util');
    const result = await promisify(execFile)(process.execPath, [
      'scripts/glass-targets-browser.mjs',
    ]);
    expect(result.stdout).toContain('PASS [RND-R103]');
  },
  180000,
);
