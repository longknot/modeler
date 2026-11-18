import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it('[RND-R021] captures starting values, restores offscreen state and does not roll back a later resize', async () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.resize(12, 8, 2);
  backend.upload(geometryBuffers());
  const value = frame();
  backend.render(value);
  canvas.gl.readPixelsImpl = (pixels, w, h) => {
    for (let row = 0; row < h; row++)
      for (let col = 0; col < w; col++) pixels.set([row, 20, 30, 128], (row * w + col) * 4);
  };
  const capture = backend.capturePixels(2, 3);
  backend.resize(30, 20, 1);
  value.viewProjection[0] = 2;
  backend.render(value);
  backend.upload(geometryBuffers(0));
  const pixels = await capture;
  expect([...pixels.slice(0, 4)]).toEqual([2, 20, 30, 128]);
  expect(pixels.length).toBe(24);
  expect([canvas.width, canvas.height]).toEqual([30, 20]);
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 30, 20]);
  expect(canvas.gl.boundFramebuffer).toBeNull();
});

it.each(['loss', 'dispose'])(
  '[RND-R021] rejects %s during readback and releases capture resources',
  async (kind) => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    canvas.gl.readPixelsImpl = () => {
      if (kind === 'loss') canvas.dispatch('webglcontextlost');
      else backend.dispose();
    };
    await expect(backend.capturePixels(2, 2)).rejects.toMatchObject({ code: 'RND-E005' });
    expect(canvas.gl.deletedFramebuffers).toBe(1);
    expect(canvas.gl.deletedRenderbuffers).toBe(2);
  },
);
