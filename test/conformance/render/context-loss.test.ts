import { describe, expect, it } from 'vitest';

import { createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from './helpers.js';

describe('context loss and restoration', () => {
  it('[RND-R004] loss prevents the default action and marks the backend unavailable', () => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    expect(backend.isAvailable()).toBe(true);

    canvas.dispatch('webglcontextlost');

    expect(backend.isAvailable()).toBe(false);
    backend.dispose();
  });

  it('[RND-R004] render, upload, and resize are inert while lost', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.upload(geometryBuffers());
    backend.resize(100, 100, 1);
    const draws = gl.draws.length;
    const uploads = gl.count('bufferData');
    const width = canvas.width;
    const viewports = gl.viewports.length;
    canvas.dispatch('webglcontextlost');

    expect(() => backend.render(frame())).not.toThrow();
    expect(() => backend.upload(geometryBuffers(7))).not.toThrow();
    expect(() => backend.resize(200, 200, 2)).not.toThrow();
    expect(gl.draws.length).toBe(draws);
    expect(gl.count('bufferData')).toBe(uploads);
    expect(canvas.width).toBe(width);
    expect(gl.viewports.length).toBe(viewports);
    backend.dispose();
  });

  it('[RND-R004] restore recreates resources and re-uploads the last geometry', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.upload(geometryBuffers(3));
    backend.resize(100, 100, 1);
    const buffersBeforeLoss = gl.createdBuffers;
    const uploadsBeforeLoss = gl.count('bufferData');
    const enablesBeforeLoss = gl.count('enable');
    const depthCallsBeforeLoss = gl.count('depthFunc');

    canvas.dispatch('webglcontextlost');
    canvas.dispatch('webglcontextrestored');

    expect(backend.isAvailable()).toBe(true);
    expect(gl.createdBuffers).toBeGreaterThan(buffersBeforeLoss);
    expect(gl.deletedPrograms).toBeGreaterThan(0);
    expect(gl.count('bufferData')).toBe(uploadsBeforeLoss + 5);
    expect(gl.count('enable')).toBe(enablesBeforeLoss + 1);
    expect(gl.count('depthFunc')).toBe(depthCallsBeforeLoss + 1);
    expect(gl.callsNamed('depthFunc').at(-1)?.args).toEqual([gl.LEQUAL]);
    expect(gl.viewports.at(-1)).toEqual([0, 0, 100, 100]);
    expect(() => backend.render(frame())).not.toThrow();
    expect(gl.draws).toHaveLength(1);
    backend.dispose();
  });

  it('[RND-R004] dispose while the context is lost does not throw', () => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.upload(geometryBuffers());
    canvas.dispatch('webglcontextlost');
    expect(() => backend.dispose()).not.toThrow();
    expect(backend.isAvailable()).toBe(false);
    expect(canvas.listenerCount('webglcontextlost')).toBe(0);
  });
});
