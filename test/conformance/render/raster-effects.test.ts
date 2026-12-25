import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import {
  type PlanarReflectionOptions,
  createModeler,
  createModelerAsync,
} from '../../../src/index.js';
import { rasterEffects, reflectedFrame } from '../../../src/render/effects.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { validateWebGPUOptions } from '../../../src/render/webgpu.js';
import { fakeCanvas } from './helpers.js';

const postShader = 'vec4 postProcess(vec2 uv,vec2 size,float time){return sceneColor(uv,0.);}';
const image = { width: 1, height: 1, data: Uint8Array.of(42, 0, 0, 255) };
it('[API-R053] validates settings and preserves both shader and plane on auto fallback', async () => {
  const canvas = fakeCanvas();
  const element = canvas.asCanvas();
  for (const bad of [
    true,
    null,
    [],
    { wrong: 2 },
    { roughness: Number.NaN },
    { resolutionScale: 0 },
    { strength: 1.1 },
    { plane: [0, 0, 0, 1] },
    { plane: [0, 1, 0, Number.POSITIVE_INFINITY] },
  ]) {
    const opts = { planarReflection: bad as PlanarReflectionOptions };
    for (const make of [
      () => createWebGL2Backend(element, opts),
      () => validateWebGPUOptions(opts),
    ])
      expect(make).toThrow(expect.objectContaining({ code: 'RND-E008' }));
  }
  expect(() => validateWebGPUOptions({ postShader, shader: 'raw' })).toThrow(
    expect.objectContaining({ code: 'RND-E006' }),
  );
  expect(() => createWebGL2Backend(element, { postShader: ' ' })).toThrow(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  await expect(
    createModelerAsync({ element, postShader: { webgl2: postShader, webgpu: '' } }),
  ).rejects.toMatchObject({ code: 'API-E004' });
  const pair = { webgl2: postShader, webgpu: 'wgsl' };
  const mirror = { strength: 0.75 };
  const pending = createModelerAsync({ element, planarReflection: mirror, postShader: pair });
  pair.webgl2 = 'mutated';
  mirror.strength = -1;
  const view = await pending;
  expect(view.technology).toBe('webgl2');
  expect(canvas.gl.shaderSources.join('')).toContain(postShader);
  expect(canvas.gl.shaderSources.join('')).toContain('planarReflection');
  view.dispose();
});
it('[RND-R210] reflects a frame across an offset and scaled plane without changing the source', () => {
  const plane: [number, number, number, number] = [0, 2, 0, -4];
  const mirror = rasterEffects({ planarReflection: { plane } })?.mirror;
  if (!mirror) throw Error('Missing mirror');
  plane[3] = 0;
  const frame = {
    cameraPosition: [2, 5, 0] as const,
    viewProjection: Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1),
  };
  const other = reflectedFrame(frame, mirror);
  expect(other.cameraPosition).toEqual([2, -1, 0]);
  expect(other.viewProjection[5]).toBe(-1);
  expect(other.viewProjection[13]).toBe(4);
  expect(frame.viewProjection[13]).toBe(0);
  expect(reflectedFrame(other, mirror).viewProjection).toEqual(frame.viewProjection);
});
it('[RND-R212] snapshots named data and checks names, limits and hook availability', () => {
  const mask = { ...image, data: image.data.slice() };
  const effects = rasterEffects({ postShader, auxiliaryImages: { mask } });
  mask.data[0] = 0;
  expect(effects?.auxiliary.mask?.data[0]).toBe(42);
  for (const table of [
    { 'bad-name': image },
    { a: image, b: image, c: image, d: image, e: image },
  ]) {
    expect(() => validateWebGPUOptions({ postShader, auxiliaryImages: table })).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
  }
  expect(() => validateWebGPUOptions({ auxiliaryImages: { mask } })).toThrow(
    expect.objectContaining({ code: 'RND-E006' }),
  );
});
it('[RND-R211] [RND-R213] installs and restores the post program and releases it on disposal', () => {
  const canvas = fakeCanvas();
  const view = createModeler({ element: canvas.asCanvas(), postShader });
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(
    canvas.gl.shaderSources.filter((s) => s.includes(postShader) && s.includes('sceneDepth')),
  ).toHaveLength(2);
  view.dispose();
  expect(canvas.gl.calls.filter((c) => c.name === 'deleteProgram')).toHaveLength(4);
});
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R210] [RND-R211] [RND-R212] [RND-R213] native mirror clipping, auxiliary pixels and post color, depth, time, size on mixed parts and capture',
  async () => {
    const run = await promisify(execFile)(process.execPath, ['scripts/effects-browser.mjs']);
    expect(run.stdout).toContain('PASS');
  },
  120000,
);
it('[API-R053] snapshots the original plane on WebGL2 selection at the offset boundary', async () => {
  const plane: [number, number, number, number] = [12, 1, 1, 12083045973594.572];
  const view = await createModelerAsync({
    element: fakeCanvas().asCanvas(),
    backend: 'webgl2',
    planarReflection: { plane },
  });
  view.dispose();
});
it('[RND-R212] [RND-R213] validates texture limits before replacing accepted WebGL2 resources', async () => {
  const canvas = fakeCanvas();
  canvas.gl.maxTextureSize = 16;
  const element = canvas.asCanvas();
  const oversized = { width: 17, height: 1, data: new Uint8Array(68) };
  expect(() =>
    createWebGL2Backend(element, { postShader, auxiliaryImages: { mask: oversized } }),
  ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
  for (const [settings, width] of [
    [{ postShader }, 16],
    [{ planarReflection: {} }, 32],
  ] as const) {
    const backend = createWebGL2Backend(element, settings);
    backend.resize(width, 16, 1);
    expect(() => backend.resize(width + 1, 16, 1)).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
    expect(canvas.width).toBe(width);
    await expect(backend.capturePixels(width + 1, 16)).rejects.toMatchObject({ code: 'RND-E005' });
    backend.dispose();
  }
});
