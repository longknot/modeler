import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it('[RND-R018] submits synchronously without fences and remembers a valid frame with empty geometry', async () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  const value = frame();
  value.viewProjection[12] = 0.25;
  expect(backend.render(value)).toBeUndefined();
  expect(canvas.gl.draws.length).toBe(0);
  value.viewProjection[12] = 0.75;
  expect(backend.upload(geometryBuffers())).toBeUndefined();
  expect(backend.resize(12, 8, 1)).toBeUndefined();
  await backend.capturePixels(2, 2);
  expect(canvas.gl.uniformMatrices.at(-1)?.[12]).toBe(0.25);
  expect(canvas.gl.callsNamed('finish')).toEqual([]);
  expect(canvas.gl.callsNamed('fenceSync')).toEqual([]);
});
