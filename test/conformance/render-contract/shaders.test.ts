import { DEFAULT_SHADERS, createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R024] snapshots GLSL overrides and preserves diagnostics for invalid GLSL', () => {
  const canvas = fakeCanvas();
  const shaders = { ...DEFAULT_SHADERS };
  const backend = createWebGL2Backend(canvas.asCanvas(), {
    shaderLanguage: 'glsl-es-300',
    shaders,
  });
  shaders.vertex = 'changed';
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(canvas.gl.shaderSources.at(-2)).toBe(DEFAULT_SHADERS.vertex);
  backend.dispose();
  const bad = fakeCanvas();
  bad.gl.compileStatus = false;
  expect(() =>
    createWebGL2Backend(bad.asCanvas(), { shaders: { vertex: 'bad GLSL', fragment: 'bad GLSL' } }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E002', log: bad.gl.compileLog }));
});
