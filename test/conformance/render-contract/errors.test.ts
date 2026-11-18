import { exportPNG } from '../../../src/export/index.js';
import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it.each([0, 1.5, Number.POSITIVE_INFINITY, 2 ** 40, 20000])(
  '[RND-R023] rejects impossible capture axis %s before allocation',
  async (width) => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    await expect(backend.capturePixels(width, 1)).rejects.toMatchObject({ code: 'RND-E005' });
    expect(canvas.gl.createdFramebuffers).toBe(0);
  },
);

it('[RND-R023] maps capture GL readback errors and preserves export wrapping', async () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  canvas.gl.readPixelsImpl = () => {
    canvas.gl.error = 0x0505;
  };
  await expect(backend.capturePixels(1, 1)).rejects.toMatchObject({ code: 'RND-E005' });
  expect(canvas.gl.deletedFramebuffers).toBe(1);
  backend.dispose();
  await expect(exportPNG(backend, 1, 1)).rejects.toMatchObject({ code: 'EXP-E004' });
});
