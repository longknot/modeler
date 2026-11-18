import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { createWebGL2Backend, expect, fakeCanvas, frame, geometryBuffers, it } from './helpers.js';

it.each(['positions', 'normals', 'colors', 'weights', 'bones'] as const)(
  '[RND-R015] rejects inconsistent %s tuples before any GPU change',
  (key) => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.upload(geometryBuffers());
    const calls = canvas.gl.count('bufferData');
    const invalid = {
      ...geometryBuffers(),
      [key]: key === 'bones' ? new Uint16Array(2) : new Float32Array(2),
    } as GeometryBuffers;
    expect(() => backend.upload(invalid)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
    expect(canvas.gl.count('bufferData')).toBe(calls);
    backend.render(frame());
    expect(canvas.gl.draws.at(-1)?.count).toBe(3);
  },
);

it.each(['positions', 'normals', 'colors', 'weights'] as const)(
  '[RND-R015] rejects non-finite %s values and preserves accepted geometry',
  (key) => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    const buffers = geometryBuffers();
    backend.upload(buffers);
    buffers[key][0] = Number.NaN;
    expect(() => backend.upload(buffers)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
    canvas.dispatch('webglcontextlost');
    canvas.dispatch('webglcontextrestored');
    const restored = canvas.gl.callsNamed('bufferData').slice(-5);
    expect(restored[0]?.args[1]).toEqual(geometryBuffers().positions);
    expect(backend.isAvailable()).toBe(true);
  },
);

it('[RND-R015] validates typed arrays and homogeneous positions, accepts empty and trailing vertices', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  expect(() =>
    backend.upload({
      ...geometryBuffers(),
      positions: new Float64Array(12),
    } as unknown as GeometryBuffers),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  const invalid = geometryBuffers();
  invalid.positions[3] = 0;
  expect(() => backend.upload(invalid)).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
  backend.upload(geometryBuffers(4));
  backend.render(frame());
  expect(canvas.gl.draws.at(-1)?.count).toBe(4);
  backend.upload(geometryBuffers(0));
  const before = canvas.gl.draws.length;
  backend.render(frame());
  expect(canvas.gl.draws.length).toBe(before);
});
