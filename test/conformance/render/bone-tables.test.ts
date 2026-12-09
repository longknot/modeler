import { expect, it } from 'vitest';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers, identity } from './helpers.js';

it('[RND-R122] derives texture capacity, clears attempted high slots and restores accepted snapshots', async () => {
  const gl = new FakeGL();
  gl.maxTextureSize = 16;
  const canvas = fakeCanvas(gl);
  const backend = createWebGL2Backend(canvas.asCanvas());
  expect(backend.getCapabilities().maxBones).toBe(64);
  expect(gl.callsNamed('texImage2D')[0]?.args.slice(2, 6)).toEqual([gl.RGBA32F, 16, 16, 0]);
  const geometry = geometryBuffers();
  geometry.bones.fill(63);
  backend.upload(geometry);
  const m = identity();
  m[12] = 3;
  const palette = Array.from({ length: 64 }, () => m.slice());
  backend.render(frame({ bones: palette }));
  expect(gl.boneTexels.at(-1)?.[63 * 16 + 12]).toBe(3);
  palette[63]?.fill(99);
  await backend.capturePixels(1, 1);
  expect(gl.boneTexels.at(-1)?.[63 * 16 + 12]).toBe(3);
  backend.render(frame({ bones: [identity()] }));
  expect(
    gl.boneTexels
      .at(-1)
      ?.slice(16)
      .every((v) => v === 0),
  ).toBe(true);
  const original = gl.texSubImage2D.bind(gl);
  gl.texSubImage2D = (...args) => {
    original(...args);
    gl.error = 0x0502;
  };
  expect(() => backend.render(frame({ bones: Array.from({ length: 64 }, () => m) }))).toThrow();
  gl.texSubImage2D = original;
  await backend.capturePixels(1, 1);
  expect(
    gl.boneTexels
      .at(-1)
      ?.slice(16)
      .every((v) => v === 0),
  ).toBe(true);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  await backend.capturePixels(1, 1);
  expect(
    gl.boneTexels
      .at(-1)
      ?.slice(16)
      .every((v) => v === 0),
  ).toBe(true);
  backend.dispose();
  // Handles are released on loss and again for the restored context.
  expect(gl.createdTextures - gl.deletedTextures).toBe(0);
});

it('[RND-R122] clears a failed longer palette even when accepted geometry uses only slot zero', async () => {
  const gl = new FakeGL();
  const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
  backend.upload(geometryBuffers());
  backend.render(frame());
  const original = gl.texSubImage2D.bind(gl);
  gl.texSubImage2D = (...args) => {
    original(...args);
    gl.error = 0x0502;
  };
  expect(() => backend.render(frame({ bones: Array.from({ length: 513 }, identity) }))).toThrow();
  gl.texSubImage2D = original;
  await backend.capturePixels(1, 1);
  expect(gl.boneTexels.at(-1)?.length).toBe(768 * 16);
  expect(
    gl.boneTexels
      .at(-1)
      ?.slice(16)
      .every((v) => v === 0),
  ).toBe(true);
  backend.dispose();
});

it('[RND-R122] releases the bone texture on partial initialization failure', () => {
  const gl = new FakeGL();
  gl.texImage2D = () => {
    throw Error('allocation');
  };
  expect(() => createWebGL2Backend(fakeCanvas(gl).asCanvas())).toThrow();
  expect(gl.createdTextures).toBe(1);
  expect(gl.deletedTextures).toBe(1);
});

it('[RND-R121] checks primitive-only capacity overflow while preserving malformed metadata errors', () => {
  const gl = new FakeGL();
  gl.maxTextureSize = 16;
  const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
  const mesh = geometryBuffers();
  const primitive = {
    kind: 'ball' as const,
    center: [0, 0, 0] as const,
    radius: 1,
    color: [1, 1, 1, 1] as const,
    weight: [0, 0, 0, 0] as const,
    bone: 63,
    firstTriangle: 0,
    triangleCount: 1,
  };
  backend.upload({ ...mesh, primitives: [primitive] });
  for (const [bone, code] of [
    [64, 'RND-E004'],
    [65536, 'RND-E008'],
    [1.5, 'RND-E008'],
  ] as const)
    expect(() => backend.upload({ ...mesh, primitives: [{ ...primitive, bone }] })).toThrowError(
      expect.objectContaining({ code }),
    );
  backend.render(frame());
  expect(gl.draws.at(-1)?.count).toBe(3);
  backend.dispose();
});
