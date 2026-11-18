import { createWebGL2Backend, expect, fakeCanvas, it } from './helpers.js';

it('[RND-R017] applies DPR once, ignores rounded zero, and preserves initial backing dimensions', () => {
  const canvas = fakeCanvas();
  canvas.width = 60;
  canvas.height = 40;
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.resize(0.01, 1, 1);
  expect([canvas.width, canvas.height]).toEqual([60, 40]);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 60, 40]);
  backend.resize(30.1, 20.1, 2);
  const count = canvas.gl.viewports.length;
  backend.resize(30.1, 20.1, 2);
  expect(canvas.gl.viewports.length).toBe(count);
  expect([canvas.width, canvas.height]).toEqual([60, 40]);
});

it.each([
  [Number.MAX_VALUE, 2, 2],
  [2 ** 53, 1, 1],
  [20000, 1, 1],
])('[RND-R017] rejects overflow and device limits atomically: %j', (w, h, dpr) => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.resize(10, 8, 1);
  expect(() => backend.resize(w, h, dpr)).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect([canvas.width, canvas.height]).toEqual([10, 8]);
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 10, 8]);
});

it('[RND-R017] rolls back backing size and viewport if a canvas allocation throws', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.resize(10, 8, 1);
  let height = canvas.height;
  Object.defineProperty(canvas, 'height', {
    get: () => height,
    set: (value: number) => {
      if (value === 100) throw new Error('allocation failed');
      height = value;
    },
  });
  expect(() => backend.resize(100, 100, 1)).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect([canvas.width, canvas.height]).toEqual([10, 8]);
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 10, 8]);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 10, 8]);
});

it('[RND-R017] rolls back a GL allocation error without committing its target', () => {
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas());
  backend.resize(12, 8, 1);
  const viewport = canvas.gl.viewport.bind(canvas.gl);
  canvas.gl.viewport = (x, y, w, h) => {
    viewport(x, y, w, h);
    if (w === 100) canvas.gl.error = 0x0505;
  };
  expect(() => backend.resize(100, 100, 1)).toThrowError(
    expect.objectContaining({ code: 'RND-E008' }),
  );
  expect([canvas.width, canvas.height]).toEqual([12, 8]);
  expect(canvas.gl.viewports.at(-1)).toEqual([0, 0, 12, 8]);
});
