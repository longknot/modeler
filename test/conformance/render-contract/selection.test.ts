import type { WebGL2BackendOptions } from '../../../src/render/index.js';
import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it.each([
  { mode: 'hybrid' },
  { mode: 'path-traced' },
  { features: ['shadows'] },
  { features: ['ambient-occlusion'] },
  { features: ['reflections'] },
  { features: ['progressive', 'progressive'] },
  { shaderLanguage: 'wgsl' },
])('[RND-R013] rejects unsupported requests without substitution: %j', (options) => {
  const canvas = fakeCanvas();
  expect(() =>
    createWebGL2Backend(canvas.asCanvas(), options as WebGL2BackendOptions),
  ).toThrowError(expect.objectContaining({ code: 'RND-E006' }));
  expect(canvas.contextRequests).toEqual([]);
});

it.each([
  null,
  1,
  { mode: 2 },
  { features: 'shadows' },
  { features: [1] },
  { shaderLanguage: 1 },
  { shaders: { vertex: 1, fragment: 'x' } },
])('[RND-R013] rejects malformed options before acquiring resources: %j', (options) => {
  const canvas = fakeCanvas();
  expect(() =>
    createWebGL2Backend(canvas.asCanvas(), options as unknown as WebGL2BackendOptions),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  expect(canvas.contextRequests).toEqual([]);
});

it('[RND-R013] honors explicit raster, empty features and GLSL settings', () => {
  const backend = createWebGL2Backend(fakeCanvas().asCanvas(), {
    mode: 'raster',
    features: [],
    shaderLanguage: 'glsl-es-300',
  });
  expect(backend.getCapabilities().enabledFeatures).toEqual([]);
  backend.dispose();
});
