import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
import { createModeler, createModelerAsync } from '../../../src/index.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { validateWebGPUOptions } from '../../../src/render/webgpu.js';
import { fakeCanvas } from './helpers.js';
const glsl =
  'vec4 shadeSurface(vec4 shaded,vec3 base,vec3 normal,vec3 eye){return vec4(base,shaded.a);}';
it('[API-R052] forwards GLSL on creation and auto fallback and snapshots before selection', async () => {
  const canvas = fakeCanvas();
  const element = canvas.asCanvas();
  const view = createModeler({ element, surfaceShader: glsl });
  expect(canvas.gl.shaderSources.join('')).toContain(glsl);
  view.dispose();
  const pair = { webgl2: glsl, webgpu: 'wgsl' };
  const fallback = fakeCanvas();
  const pending = createModelerAsync({ element: fallback.asCanvas(), surfaceShader: pair });
  pair.webgl2 = 'changed';
  const asyncView = await pending;
  expect(asyncView.technology).toBe('webgl2');
  expect(fallback.gl.shaderSources.join('')).toContain(glsl);
  asyncView.dispose();
  await expect(
    createModelerAsync({ element, surfaceShader: { webgl2: '', webgpu: 'wgsl' } }),
  ).rejects.toMatchObject({ code: 'API-E004' });
});
it('[RND-R208] restores surface shaders with the native texture and shadow bindings', () => {
  const canvas = fakeCanvas();
  const element = canvas.asCanvas();
  expect(() =>
    createWebGL2Backend(element, { surfaceShader: glsl, shaders: { vertex: '', fragment: '' } }),
  ).toThrow(expect.objectContaining({ code: 'RND-E006' }));
  expect(() => createWebGL2Backend(element, { surfaceShader: ' ' })).toThrow(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  const backend = createWebGL2Backend(element, { surfaceShader: glsl });
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(
    canvas.gl.shaderSources.filter(
      (source) => source.includes(glsl) && source.includes('uMaterialImage'),
    ),
  ).toHaveLength(2);
  backend.dispose();
});
it('[RND-R209] validates WGSL and retains native sampler bindings even without images', () => {
  expect(validateWebGPUOptions({ surfaceShader: 'wgsl' })).toMatchObject({
    preview: true,
    surfaceShader: 'wgsl',
    images: {},
  });
  expect(() => validateWebGPUOptions({ surfaceShader: ' ' })).toThrow(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(() => validateWebGPUOptions({ surfaceShader: 'wgsl', shader: 'raw' })).toThrow(
    expect.objectContaining({ code: 'RND-E006' }),
  );
});
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R208] [RND-R209] native material and shadow inputs on mixed draws and capture',
  async () => {
    const result = await promisify(execFile)(process.execPath, ['scripts/surface-browser.mjs']);
    expect(result.stdout).toContain('PASS');
  },
  120000,
);
