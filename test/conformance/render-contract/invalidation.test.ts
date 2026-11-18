import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it('[RND-R019] detects changed geometry values in reused objects without allocating new GL objects', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  const buffers = geometryBuffers();
  backend.upload(buffers);
  const allocations = canvas.gl.createdBuffers;
  buffers.positions[0] = 0.5;
  backend.upload(buffers);
  backend.render(frame());
  expect((canvas.gl.callsNamed('bufferData').at(-5)?.args[1] as Float32Array)[0]).toBe(0.5);
  expect(canvas.gl.createdBuffers).toBe(allocations);
});

it('[RND-R019] submits changed camera, light and bone values in a reused frame', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.upload(geometryBuffers());
  const value = frame();
  backend.render(value);
  value.viewProjection[12] = 0.25;
  const bone = value.bones[0];
  if (bone === undefined) throw new Error('Expected bone zero');
  bone[12] = 0.5;
  backend.render(value);
  expect(canvas.gl.uniformMatrices.at(-2)?.[12]).toBe(0.25);
  expect(canvas.gl.uniformMatrices.at(-1)?.[12]).toBe(0.5);
});
