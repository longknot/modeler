import { describe, expect, it } from 'vitest';

import { RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { FakeGL, fakeCanvas } from './helpers.js';

describe('WebGL2 context and shader errors', () => {
  it('[RND-R001] requests a webgl2 context', () => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.dispose();
    expect(canvas.contextRequests).toEqual(['webgl2']);
  });

  it('[RND-R001] reports RND-E001 when no webgl2 context is available', () => {
    const canvas = fakeCanvas();
    canvas.setContextAvailable(false);
    let caught: unknown;
    try {
      createWebGL2Backend(canvas.asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect((caught as RenderError).code).toBe('RND-E001');
  });

  it('[RND-R001] reports RND-E002 with the compile log', () => {
    const gl = new FakeGL();
    gl.compileStatus = false;
    gl.compileLog = 'vertex compile exploded';
    let caught: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect((caught as RenderError).code).toBe('RND-E002');
    expect((caught as RenderError).log).toContain('vertex compile exploded');
    expect(gl.deletedShaders).toBe(gl.createdShaders);
  });

  it('[RND-R001] reports RND-E002 and cleans up when the fragment shader fails', () => {
    const gl = new FakeGL();
    gl.compileFailures.add(gl.FRAGMENT_SHADER);
    let caught: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect((caught as RenderError).code).toBe('RND-E002');
    expect(gl.deletedShaders).toBe(gl.createdShaders);
    expect(gl.createdPrograms).toBe(0);
  });

  it('[RND-R001] reports RND-E003 when program allocation fails and cleans up shaders', () => {
    const gl = new FakeGL();
    const createProgram = gl.createProgram.bind(gl);
    let calls = 0;
    gl.createProgram = (): object => {
      calls++;
      if (calls === 1) return null as unknown as object;
      return createProgram();
    };
    let caught: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect((caught as RenderError).code).toBe('RND-E003');
    expect(gl.deletedShaders).toBe(gl.createdShaders);
  });

  it('[RND-R001] reports RND-E002 with the link log', () => {
    const gl = new FakeGL();
    gl.linkStatus = false;
    gl.linkLog = 'link exploded';
    let caught: unknown;
    try {
      createWebGL2Backend(fakeCanvas(gl).asCanvas());
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RenderError);
    expect((caught as RenderError).code).toBe('RND-E002');
    expect((caught as RenderError).log).toContain('link exploded');
    expect(gl.deletedPrograms).toBe(gl.createdPrograms);
  });
});
