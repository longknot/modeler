import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R012] reports isolated mode-specific capabilities without GL queries', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  const calls = canvas.gl.calls.length;
  const expected = {
    contractVersion: 1,
    maxBones: 65536,
    technology: 'webgl2',
    mode: 'raster',
    supportedFeatures: [],
    enabledFeatures: [],
    supportedMaterialModels: [],
  };
  expect(backend.getCapabilities()).toEqual(expected);
  const descriptor = backend.getCapabilities();
  try {
    (descriptor.enabledFeatures as string[]).push('shadows');
  } catch {
    /* frozen descriptors are valid */
  }
  try {
    Object.assign(descriptor, { mode: 'path-traced' });
  } catch {
    /* likewise */
  }
  expect(backend.getCapabilities()).toEqual(expected);
  expect(canvas.gl.calls.length).toBe(calls);
  canvas.dispatch('webglcontextlost');
  expect(backend.getCapabilities()).toEqual(expected);
  backend.dispose();
  expect(backend.getCapabilities()).toEqual(expected);
});
