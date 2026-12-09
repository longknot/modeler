import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { afterEach, expect, it, vi } from 'vitest';
import { snapshotEnvironmentMap } from '../../../src/environment/index.js';
import {
  evaluateDiffuseSH,
  prepareRasterEnvironment,
  sampleEnvironment,
} from '../../../src/render/environment-lighting.js';
import {
  mappedMaterialVertices,
  validateMappedFrame,
  validateMappedGeometry,
} from '../../../src/render/webgpu-environment.js';
import { createWebGPUBackend, validateWebGPUOptions } from '../../../src/render/webgpu.js';
import { frame, geometryBuffers } from '../render/helpers.js';

const uniform = (width = 1, height = 1) =>
  snapshotEnvironmentMap({
    width,
    height,
    pixels: Float32Array.from(Array.from({ length: width * height }, () => [0.4, 0.2, 0.1]).flat()),
  });

afterEach(() => vi.unstubAllGlobals());

it('[RND-R134] validates and snapshots mapped options before acquisition while preserving default shader selection', async () => {
  const adapter = vi.fn();
  vi.stubGlobal('navigator', { gpu: { requestAdapter: adapter } });
  for (const environmentMap of [
    null,
    {},
    { ...uniform(), width: 0 },
    { ...uniform(), intensity: -1 },
    { ...uniform(), rotation: Number.NaN },
    { ...uniform(), pixels: new Float32Array([0, Number.POSITIVE_INFINITY, 0]) },
  ])
    await expect(
      createWebGPUBackend({} as HTMLCanvasElement, { environmentMap } as never),
    ).rejects.toMatchObject({ code: 'RND-E008' });
  await expect(
    createWebGPUBackend({} as HTMLCanvasElement, { environmentMap: uniform(), shader: '' }),
  ).rejects.toMatchObject({ code: 'RND-E006' });
  expect(adapter).not.toHaveBeenCalled();
  const map = uniform();
  const accepted = validateWebGPUOptions({ environmentMap: map });
  map.pixels.fill(0);
  expect(accepted.environmentMap?.pixels[0]).toBeCloseTo(0.4);
  expect(validateWebGPUOptions({}).environmentMap).toBeUndefined();
  expect(validateWebGPUOptions({ shader: 'custom' }).shader).toBe('custom');
});

it('[RND-R135] constant SH and prefilters remain isotropic for tiny and ordinary images', () => {
  for (const [width, height] of [
    [1, 1],
    [2, 1],
    [16, 8],
  ]) {
    const prepared = prepareRasterEnvironment(uniform(width, height));
    expect(prepared.prefilter.length).toBe(64 * 32 * 6 * 4);
    for (const direction of [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ])
      evaluateDiffuseSH(prepared.sh, direction).forEach((value, channel) =>
        expect(value).toBeCloseTo([0.4, 0.2, 0.1][channel] as number, 5),
      );
    for (let i = 0; i < prepared.prefilter.length; i += 4)
      expect(Array.from(prepared.prefilter.subarray(i, i + 3))).toEqual(
        Array.from(uniform().pixels),
      );
  }
});

it('[RND-R135] projects directional light and deterministically prefilters with wrapped bilinear lookups', () => {
  const map = snapshotEnvironmentMap({
    width: 8,
    height: 4,
    pixels: Float32Array.from(
      Array.from({ length: 32 }, (_, i) => (i < 16 ? [2, 0.2, 0.1] : [0.1, 0.2, 2])).flat(),
    ),
  });
  const a = prepareRasterEnvironment(map);
  const b = prepareRasterEnvironment(map);
  expect(a.sh).toEqual(b.sh);
  expect(a.prefilter).toEqual(b.prefilter);
  expect(evaluateDiffuseSH(a.sh, [0, 1, 0])[0]).toBeGreaterThan(
    evaluateDiffuseSH(a.sh, [0, -1, 0])[0] as number,
  );
  expect(a.prefilter.every(Number.isFinite)).toBe(true);
  const upper = (12 * 64 + 32) * 4;
  const lower = (19 * 64 + 32) * 4;
  const rough = 5 * 64 * 32 * 4;
  expect(a.prefilter[upper] as number).toBeGreaterThan(
    (a.prefilter[rough + upper] as number) + 0.15,
  );
  expect(a.prefilter[rough + lower] as number).toBeGreaterThan(
    (a.prefilter[lower] as number) + 0.15,
  );
  expect(sampleEnvironment(map, [0, 1, 0])[0]).toBeCloseTo(2);
  expect(sampleEnvironment(map, [0, -1, 0])[2]).toBeCloseTo(2);
}, 15000);

it('[RND-R136] packs explicit and legacy material vertices and rejects mapped-only numeric overflow', () => {
  const g = geometryBuffers();
  const material = {
    model: 'surface-v1',
    baseColor: [0.2, 0.4, 0.8],
    emission: [1, 2, 3],
    reflectivity: 0.3,
    metallicity: 0.8,
    glossiness: 0.6,
    transmission: 0.1,
    ior: 1.5,
  } as const;
  const explicit = { ...g, materials: [material], materialIds: new Uint32Array([0]) };
  const packed = mappedMaterialVertices(explicit);
  expect(Array.from(packed.slice(0, 12))).toEqual(
    Array.from(Float32Array.from([0.2, 0.4, 0.8, 0.3, 1, 2, 3, 0.8, 0.6, 0.1, 1.5, 1])),
  );
  expect(mappedMaterialVertices(g)[11]).toBe(0);
  expect(() =>
    validateMappedGeometry({ ...explicit, materials: [{ ...material, ior: 5 }] }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  g.positions[0] = 1000001;
  expect(() => validateMappedGeometry(g)).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(() => validateMappedFrame(frame({ cameraPosition: [1e300, 0, 0] }))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(() => validateMappedFrame(frame({ viewProjection: new Float32Array(16) }))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
});

it.skipIf(process.env.MODELER_RASTER_ENVIRONMENT_BROWSER !== '1')(
  '[RND-R134] [RND-R136] [RND-R137] WebGPU raster environments render deterministic material and background images with owned lifecycle',
  async () => {
    const result = await promisify(execFile)(
      process.execPath,
      ['scripts/webgpu-environment-browser.mjs'],
      { timeout: 180000 },
    );
    expect(result.stdout).toContain('PASS WebGPU raster environments');
  },
  190000,
);
