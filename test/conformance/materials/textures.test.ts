import { expect, it } from 'vitest';
import { parse } from '../../../src/language/index.js';
import { snapshotMaterial } from '../../../src/materials/index.js';
import {
  snapshotTextureImages,
  textureDrawRuns,
  textureMipmaps,
} from '../../../src/render/texture-images.js';
import { assertMaterialSupport } from '../../../src/render/validation.js';
import { TRI, geometry, lower, source } from './helpers.js';

it('[MAT-R017] parses and scopes named texture material state without changing old records', () => {
  const g = geometry(
    source(
      `MATERIAL {texture "Brick" uvscale 2 -3 uvoffset .2 .3 wrap "clamp" filter "nearest"} ${TRI} PUSH MATERIAL {texture "Other"} ${TRI} POP ${TRI} MATERIAL {texture ""} ${TRI}`,
    ),
  );
  expect(g.materials?.map((m) => m.texture)).toEqual(['Brick', 'Other', undefined]);
  expect(g.materials?.[0]).toMatchObject({
    uvScale: [2, -3],
    uvOffset: [0.2, 0.3],
    textureWrap: 'clamp',
    textureFilter: 'nearest',
  });
  expect(Array.from(g.materialIds ?? [])).toEqual([0, 1, 0, 2]);
  expect(Object.keys(g.materials?.[2] ?? {})).toHaveLength(8);
  const m = g.materials?.[0];
  const copy = snapshotMaterial(m);
  expect(copy).toEqual(m);
  expect(copy.uvScale).not.toBe(m?.uvScale);
});

it('[MAT-R017] rejects malformed texture properties with material error values', () => {
  for (const body of [
    'texture 3',
    'texture "a" texture "b"',
    'uvscale 1',
    'wrap "mirror"',
    'filter "cubic"',
  ]) {
    const p = parse(source(`MATERIAL {${body}} ${TRI}`));
    if (p.ok)
      expect(lower(source(`MATERIAL {${body}} ${TRI}`))).toMatchObject({
        ok: false,
        diagnostics: [{ code: 'MAT-E002' }],
      });
    else expect(p.diagnostics[0]?.code).toBe('MAT-E001');
  }
});

it('[MAT-R018] snapshots bounded image bytes and builds linear-light odd-dimension mips', () => {
  const data = Uint8Array.from([0, 0, 0, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
  const images = snapshotTextureImages({ map: { width: 3, height: 1, data } });
  data.fill(0);
  expect(images.map?.data[4]).toBe(255);
  const levels = textureMipmaps(images.map ?? { width: 1, height: 1, data: new Uint8Array(4) });
  expect(levels.map((m) => [m.width, m.height])).toEqual([
    [3, 1],
    [1, 1],
  ]);
  expect(levels[1]?.data[0]).toBeGreaterThan(210);
  expect(levels[1]?.data[0]).toBeLessThan(215);
  expect(() => snapshotTextureImages({ bad: { width: 0, height: 1, data } })).toThrow();
  expect(() => snapshotTextureImages({ bad: { width: 4097, height: 1, data } })).toThrow();
  expect(() =>
    snapshotTextureImages({ bad: { width: 1, height: 1, data: new Uint8Array(3) } }),
  ).toThrow();
});

it('[RND-R164] [RND-R165] [RND-R181] preserves ordered material binding runs including BALL and rejects missing images and unsupported backends', () => {
  const g = geometry(
    source(
      `MATERIAL {texture "A"} ${TRI} MATERIAL {texture "B"} ${TRI} MATERIAL {texture "A"} ${TRI}`,
    ),
  );
  const img = { width: 1, height: 1, data: new Uint8Array([255, 0, 0, 255]) };
  const images = snapshotTextureImages({ A: img, B: img });
  expect(textureDrawRuns(g, images).map((r) => [r.first, r.count, r.texture])).toEqual([
    [0, 3, 'A'],
    [3, 3, 'B'],
    [6, 3, 'A'],
  ]);
  expect(() => textureDrawRuns(g, {})).toThrow('A');
  const ball = geometry(source('MATERIAL {texture "A"} BALL {}'));
  expect(textureDrawRuns(ball, images)).toMatchObject([{ first: 0, count: 2880, texture: 'A' }]);
  expect(() => textureDrawRuns(ball, {})).toThrow('Missing texture image A');
  expect(() => assertMaterialSupport(ball, undefined)).toThrow('texture');
  expect(() =>
    assertMaterialSupport(g, {
      contractVersion: 1,
      technology: 'custom',
      mode: 'raster',
      supportedFeatures: [],
      enabledFeatures: [],
      supportedMaterialModels: ['surface-v1'],
    }),
  ).toThrow('texture');
});

it('[RND-R165] validates image profiles and custom shader combinations before GPU acquisition', async () => {
  const { validateWebGPUOptions } = await import('../../../src/render/webgpu.js');
  const data = new Uint8Array([128, 64, 32, 255]);
  const accepted = validateWebGPUOptions({ images: { A: { width: 1, height: 1, data } } });
  data.fill(0);
  expect(accepted.images?.A?.data[0]).toBe(128);
  expect(accepted.environmentMap?.intensity).toBe(0);
  expect(() => validateWebGPUOptions({ images: {}, shader: 'custom' })).toThrowError(
    expect.objectContaining({ code: 'RND-E006' }),
  );
  expect(() =>
    validateWebGPUOptions({ images: { A: { width: 1, height: 1, data: new Uint8Array(1) } } }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(validateWebGPUOptions({}).environmentMap).toBeUndefined();
});

it('[RND-R165] bounds independent bindings and alternating draw runs before allocation', () => {
  const g = geometry(source(`MATERIAL {texture "A"} ${TRI}`));
  const m = g.materials?.[0];
  if (!m) throw Error('Missing fixture material');
  const images = { A: { width: 1, height: 1, data: new Uint8Array([255, 255, 255, 255]) } };
  const materials = Array.from({ length: 257 }, (_, i) => ({ ...m, uvOffset: [i, 0] as const }));
  expect(() =>
    textureDrawRuns(
      {
        ...g,
        materials,
        materialIds: Uint32Array.from(materials, (_, i) => i),
        bones: new Uint16Array(257 * 3),
      },
      images,
    ),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(() =>
    textureDrawRuns(
      {
        ...g,
        materials: materials.slice(0, 2),
        materialIds: Uint32Array.from({ length: 4097 }, (_, i) => i % 2),
        bones: new Uint16Array(4097 * 3),
      },
      images,
    ),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
});
