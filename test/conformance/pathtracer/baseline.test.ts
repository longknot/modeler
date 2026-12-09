import { expect, it } from 'vitest';
import { validateTracerOptions } from '../../../src/render/pathtracer/backend.js';
import {
  IDENTITY,
  bones,
  inverse,
  packScene,
  refit,
} from '../../../src/render/pathtracer/scene.js';
import { frame, geometryBuffers } from '../render/helpers.js';
it('[RND-R034] [RND-R035] validates explicit mode and bounded deterministic options before platform acquisition', () => {
  expect(validateTracerOptions().seed).toBe(0);
  for (const v of [
    { previewSamples: 0 },
    { captureSamples: 1.1 },
    { seed: -1 },
    { environment: [0, Number.NaN, 1] },
  ])
    expect(() => validateTracerOptions(v as never)).toThrow();
  expect(() => validateTracerOptions({ mode: 'raster' })).toThrowError(
    expect.objectContaining({ code: 'RND-E006' }),
  );
});
it('[RND-R036] [RND-R038] [RND-R041] preserves triangle source attributes and deterministic acceleration order', () => {
  const g = geometryBuffers();
  const a = packScene(g);
  const b = packScene(g);
  expect(a.packed).toEqual(b.packed);
  expect(a.bvh?.indices).toEqual(b.bvh?.indices);
  expect(g.positions).toEqual(geometryBuffers().positions);
});
it('[RND-R037] rejects singular and infinity-crossing projections with deterministic inverse', () => {
  expect(inverse(IDENTITY)).toEqual(IDENTITY);
  expect(() => inverse(new Float32Array(16))).toThrow();
  const crossing = IDENTITY.slice();
  crossing[3] = 2;
  expect(() => inverse(crossing)).toThrow();
});
it('[RND-R042] [RND-R050] refits posed bounds without changing source geometry or topology', () => {
  const scene = packScene(geometryBuffers());
  const before = scene.packed.slice();
  const indices = scene.bvh?.indices.slice();
  const matrix = IDENTITY.slice();
  matrix[12] = 2;
  const result = refit(scene, bones({ ...frame(), bones: [matrix] }));
  expect(new Float32Array(result)[0]).toBeGreaterThan(0);
  expect(scene.packed).toEqual(before);
  expect(scene.bvh?.indices).toEqual(indices);
});

it('[RND-R035] rejects sparse features, null and invalid scheduler options', () => {
  for (const value of [
    { features: new Array(1) },
    { scheduler: null },
    { scheduler: 0 },
    { previewSamples: null },
    { features: null },
  ])
    expect(() => validateTracerOptions(value as never)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});
it('[RND-R037] normalizes homogeneous inverse scale before Float32 uniforms', () => {
  const m = IDENTITY.map((v) => v * 3e38);
  expect(inverse(m)).toEqual(IDENTITY);
});
it('[RND-R042] pads bounds for cancellation in GPU bone arithmetic', () => {
  const g = geometryBuffers();
  g.positions.set([1e6, 1e6, 0, 1, 1e6, 1e6, 1, 1, 1e6, 1e6, 2, 1]);
  const scene = packScene(g);
  const m = IDENTITY.slice();
  m[0] = 1e6;
  m[4] = -1e6;
  m[12] = 1;
  const bounds = new Float32Array(refit(scene, bones({ ...frame(), bones: [m] })));
  expect(bounds[0]).toBeLessThan(-1000);
  expect(bounds[4]).toBeGreaterThan(1000);
});
