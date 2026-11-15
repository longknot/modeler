import { describe, expect, it } from 'vitest';

import { RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas, frame, geometryBuffers } from './helpers.js';

describe('renderer resource disposal', () => {
  it('[RND-R002] dispose deletes every owned GL resource exactly once', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    backend.render(frame());
    backend.dispose();

    expect(gl.deletedPrograms).toBe(gl.createdPrograms);
    expect(gl.deletedBuffers).toBe(gl.createdBuffers);
    expect(gl.deletedVaos).toBe(gl.createdVaos);
    expect(gl.createdBuffers).toBe(5);
    expect(gl.createdVaos).toBe(1);
  });

  it('[RND-R002] dispose is idempotent', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers());
    backend.dispose();
    const deletedBuffers = gl.deletedBuffers;
    const deletedPrograms = gl.deletedPrograms;
    backend.dispose();
    expect(gl.deletedBuffers).toBe(deletedBuffers);
    expect(gl.deletedPrograms).toBe(deletedPrograms);
  });

  it('[RND-R002] dispose removes listeners and makes operations no-ops', () => {
    const gl = new FakeGL();
    const canvas = fakeCanvas(gl);
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.upload(geometryBuffers());
    backend.render(frame());
    const draws = gl.draws.length;
    const uploads = gl.count('bufferData');

    backend.dispose();

    expect(backend.isAvailable()).toBe(false);
    expect(gl.deletedShaders).toBe(gl.createdShaders);
    expect(canvas.listenerCount('webglcontextlost')).toBe(0);
    expect(canvas.listenerCount('webglcontextrestored')).toBe(0);
    backend.render(frame());
    backend.upload(geometryBuffers());
    backend.resize(100, 100, 2);
    expect(gl.draws.length).toBe(draws);
    expect(gl.count('bufferData')).toBe(uploads);
    expect(gl.viewports).toHaveLength(0);
  });

  it('[RND-R002] construction failure deletes partially created buffers', () => {
    const gl = new FakeGL();
    let created = 0;
    const createBuffer = gl.createBuffer.bind(gl);
    gl.createBuffer = (): object => {
      created++;
      if (created === 3) {
        throw new RenderError('RND-E003', 'simulated buffer failure');
      }
      return createBuffer();
    };
    let caught: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect(gl.createdBuffers).toBe(2);
    expect(gl.deletedBuffers).toBe(gl.createdBuffers);
    expect(gl.deletedVaos).toBe(gl.createdVaos);
  });

  it('[RND-R002] re-uploading replaces data without leaking new GL objects', () => {
    const gl = new FakeGL();
    const backend = createWebGL2Backend(fakeCanvas(gl).asCanvas());
    backend.upload(geometryBuffers(3));
    backend.upload(geometryBuffers(6));
    expect(gl.createdBuffers).toBe(5);
    expect(gl.deletedBuffers).toBe(0);
    backend.dispose();
  });
});
