import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R022] rejects progressive requests for the finite raster profile', async () => {
  const canvas = fakeCanvas();
  expect(() => createWebGL2Backend(canvas.asCanvas(), { features: ['progressive'] })).toThrowError(
    expect.objectContaining({ code: 'RND-E006' }),
  );
  expect(canvas.contextRequests).toEqual([]);
  const backend = createWebGL2Backend(canvas.asCanvas());
  await backend.capturePixels(2, 2);
  await backend.capturePixels(2, 2);
  expect(canvas.gl.readPixelsCalls.length).toBe(2);
  expect(backend.getCapabilities().enabledFeatures).not.toContain('progressive');
});
