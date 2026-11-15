import { describe, expect, it } from 'vitest';

import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas } from './helpers.js';

describe('canvas sizing', () => {
  it('[RND-R005] applies devicePixelRatio to the backing store and viewport', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());

    backend.resize(300, 150, 2);

    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(300);
    expect(gl.viewports).toEqual([[0, 0, 600, 300]]);
    backend.dispose();
  });

  it('[RND-R005] repeated identical resizes are idempotent', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());

    backend.resize(300, 150, 2);
    backend.resize(300, 150, 2);

    expect(canvas.width).toBe(600);
    expect(canvas.height).toBe(300);
    expect(gl.viewports).toHaveLength(1);
    backend.dispose();
  });

  it('[RND-R005] changing dpr does not accumulate scaling', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());

    backend.resize(300, 150, 2);
    backend.resize(300, 150, 1);

    expect(canvas.width).toBe(300);
    expect(canvas.height).toBe(150);
    expect(gl.viewports).toEqual([
      [0, 0, 600, 300],
      [0, 0, 300, 150],
    ]);
    backend.dispose();
  });

  it('[RND-R005] ignores non-positive or non-finite sizes', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());

    backend.resize(0, 150, 2);
    backend.resize(300, Number.NaN, 2);
    backend.resize(300, 150, 0);

    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
    expect(gl.viewports).toHaveLength(0);
    backend.dispose();
  });
});
