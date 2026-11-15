import { describe, expect, it } from 'vitest';

import { RenderError, createWebGL2Backend } from '../../../src/render/index.js';
import { fakeCanvas } from './helpers.js';

describe('WebGL2-only backend', () => {
  it('[RND-R009] only requests the webgl2 context type', () => {
    const canvas = fakeCanvas();
    const backend = createWebGL2Backend(canvas.asCanvas());
    backend.dispose();
    expect(canvas.contextRequests).toEqual(['webgl2']);
    expect(canvas.contextRequests).not.toContain('webgl');
    expect(canvas.contextRequests).not.toContain('experimental-webgl');
  });

  it('[RND-R009] does not fall back to WebGL1 when webgl2 is missing', () => {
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
    expect(canvas.contextRequests).toEqual(['webgl2']);
  });
});
