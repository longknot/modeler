import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it('[RND-R011] consumes shared inputs without source evaluation or input mutation', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  const buffers = geometryBuffers();
  const value = frame();
  const before = structuredClone({ buffers, value });
  backend.upload(buffers);
  backend.render(value);
  backend.resize(12, 8, 1);
  backend.dispose();
  expect({ buffers, value }).toEqual(before);
});

it('[RND-R011] imports the render entry point without a browser or device', async () => {
  expect(typeof document).toBe('undefined');
  const entry = await import('../../../src/render/index.js');
  expect(typeof entry.createWebGL2Backend).toBe('function');
});
