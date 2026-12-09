import type { RenderFrame } from '../../../src/render/index.js';
import {
  createWebGL2Backend,
  expect,
  fakeCanvas,
  frame,
  geometryBuffers,
  identity,
  it,
} from './helpers.js';

it.each([
  { viewProjection: new Float32Array(15) },
  { viewProjection: new Float32Array(16).fill(Number.NaN) },
  { cameraPosition: [0, Number.POSITIVE_INFINITY, 0] },
  { lights: [{ position: [0, 0], color: [1, 1, 1] }] },
  { bones: [new Float32Array(16).fill(Number.POSITIVE_INFINITY)] },
])('[RND-R016] rejects malformed frames without replacing accepted values: %j', async (value) => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.upload(geometryBuffers());
  backend.render(frame());
  expect(() => backend.render(frame(value as Partial<RenderFrame>))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  const capture = backend.capturePixels(1, 1);
  expect(canvas.gl.uniformMatrices.at(-2)).toEqual(identity());
  await capture;
});

it('[RND-R016] validates bones with empty geometry and ignores lights after the first four', async () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  expect(() => backend.render(frame({ bones: [new Float32Array(15)] }))).toThrowError(
    expect.objectContaining({ code: 'RND-E004' }),
  );
  const lights = Array.from({ length: 4 }, () => ({
    position: [1, 2, 3] as const,
    color: [0.1, 0.2, 0.3] as const,
  }));
  const value: RenderFrame = {
    viewProjection: identity(),
    lights: [...lights, { position: [Number.NaN, 0, 0], color: [1, 1, 1] }],
  };
  backend.render(value);
  backend.upload(geometryBuffers());
  await backend.capturePixels(1, 1);
  expect(canvas.gl.boneTexels.at(-1)?.every((value) => value === 0)).toBe(true);
  expect(canvas.gl.uniforms.at(-1)?.value).toBe(4);
});

it.each([
  { cameraPosition: Array(3) },
  { lights: [{ position: Array(3), color: [1, 1, 1] }] },
  { lights: [{ position: [1, 2, 3], color: Array(3) }] },
  { lights: Array(3) },
])('[RND-R016] rejects sparse vectors and consumed lights atomically: %j', async (invalid) => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.upload(geometryBuffers());
  backend.render(frame());
  const draws = canvas.gl.draws.length;
  expect(() => backend.render(frame(invalid as Partial<RenderFrame>))).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect(canvas.gl.draws.length).toBe(draws);
  await backend.capturePixels(1, 1);
  expect(canvas.gl.uniformMatrices.at(-2)).toEqual(identity());
});
