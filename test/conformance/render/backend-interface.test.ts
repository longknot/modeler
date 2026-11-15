import { describe, expect, it } from 'vitest';

import type { GeometryBuffers } from '../../../src/geometry/index.js';
import type { RenderBackend, RenderFrame } from '../../../src/render/index.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { fakeCanvas, frame, geometryBuffers } from './helpers.js';

function drawWith(backend: RenderBackend, buffers: GeometryBuffers, value: RenderFrame): void {
  backend.upload(buffers);
  backend.render(value);
  backend.dispose();
}

describe('render backend interface', () => {
  it('[RND-R006] a WebGL2 backend satisfies the swappable RenderBackend contract', () => {
    const backend: RenderBackend = createWebGL2Backend(fakeCanvas().asCanvas());
    expect(typeof backend.resize).toBe('function');
    expect(typeof backend.upload).toBe('function');
    expect(typeof backend.render).toBe('function');
    expect(typeof backend.isAvailable).toBe('function');
    expect(typeof backend.capturePixels).toBe('function');
    expect(typeof backend.dispose).toBe('function');
    backend.dispose();
  });

  it('[RND-R006] generic consumers only depend on RenderBackend', () => {
    const calls: string[] = [];
    const backend: RenderBackend = {
      resize: () => calls.push('resize'),
      upload: () => calls.push('upload'),
      render: () => calls.push('render'),
      isAvailable: () => true,
      capturePixels: async () => {
        calls.push('capturePixels');
        return new Uint8Array(0);
      },
      dispose: () => calls.push('dispose'),
    };
    drawWith(backend, geometryBuffers(), frame());
    expect(calls).toEqual(['upload', 'render', 'dispose']);
  });
});
