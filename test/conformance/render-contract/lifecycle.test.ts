import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { RenderFrame } from '../../../src/render/index.js';
import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it('[RND-R020] ignores malformed submissions while unavailable and restores accepted values', async () => {
  const canvas = fakeCanvas();
  canvas.gl.maxTextureSize = 16;
  const backend = createWebGL2Backend(canvas.asCanvas());
  const buffers = geometryBuffers();
  backend.upload(buffers);
  backend.render(frame());
  backend.resize(12, 8, 1);
  buffers.bones[0] = 64;
  expect(() => backend.upload(buffers)).toThrowError(expect.objectContaining({ code: 'RND-E004' }));
  canvas.dispatch('webglcontextlost');
  const calls = canvas.gl.calls.length;
  backend.upload(null as unknown as GeometryBuffers);
  backend.render(null as unknown as RenderFrame);
  backend.resize(Number.POSITIVE_INFINITY, 1, 1);
  expect(canvas.gl.calls.length).toBe(calls);
  await expect(backend.capturePixels(1, 1)).rejects.toMatchObject({ code: 'RND-E005' });
  canvas.dispatch('webglcontextrestored');
  expect(backend.isAvailable()).toBe(true);
  expect(canvas.gl.callsNamed('bufferData').at(-1)?.args[1]).toEqual(new Uint16Array(3));
  await backend.capturePixels(1, 1);
  expect(canvas.gl.draws.at(-1)?.count).toBe(3);
  backend.dispose();
  backend.dispose();
  expect(backend.isAvailable()).toBe(false);
  expect(canvas.listenerCount('webglcontextrestored')).toBe(0);
});

it('[RND-R020] releases other resources even if one delete operation throws', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  let attempted = 0;
  canvas.gl.deleteBuffer = () => {
    attempted++;
    throw new Error('device gone');
  };
  expect(() => backend.dispose()).not.toThrow();
  expect(attempted).toBe(5);
  expect(canvas.gl.deletedPrograms).toBe(1);
  expect(canvas.gl.deletedVaos).toBe(1);
  expect(backend.isAvailable()).toBe(false);
  backend.dispose();
  expect(attempted).toBe(5);
});

it('[RND-R020] never deletes invalidated handles against the restored context', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.upload(geometryBuffers());
  backend.render(frame());
  const stale = new Set(canvas.gl.buffers);
  const deleteBuffer = canvas.gl.deleteBuffer.bind(canvas.gl);
  let restored = false;
  canvas.gl.deleteBuffer = (buffer) => {
    deleteBuffer(buffer);
    if (restored && stale.has(buffer as (typeof canvas.gl.buffers)[number]))
      canvas.gl.error = 0x0502;
  };
  canvas.dispatch('webglcontextlost');
  restored = true;
  canvas.dispatch('webglcontextrestored');
  expect(backend.isAvailable()).toBe(true);
  expect(canvas.gl.error).toBe(0);
  backend.dispose();
});
