import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeCanvas } from '../render/helpers.js';

describe('public api lifecycle', () => {
  it('[API-R002] creates a view bound to a host canvas and disposes idempotently', () => {
    const canvas = fakeCanvas();
    const view = createModeler({ element: canvas.asCanvas() });

    expect(canvas.contextRequests).toContain('webgl2');
    expect(typeof view.compile).toBe('function');
    expect(typeof view.play).toBe('function');
    expect(typeof view.pause).toBe('function');
    expect(typeof view.seek).toBe('function');
    expect(typeof view.onProgress).toBe('function');
    expect(typeof view.getParams).toBe('function');
    expect(typeof view.getPresets).toBe('function');
    expect(typeof view.getParamValues).toBe('function');
    expect(typeof view.setParams).toBe('function');
    expect(typeof view.exportSTL).toBe('function');
    expect(typeof view.exportPNG).toBe('function');
    expect(typeof view.dispose).toBe('function');

    view.dispose();
    expect(canvas.listenerCount('webglcontextlost')).toBe(0);
    expect(() => view.dispose()).not.toThrow();
  });

  it('[API-R002] binds an injected backend without reading the host element', () => {
    const backend = {
      resize: () => undefined,
      upload: () => undefined,
      render: () => undefined,
      isAvailable: () => false,
      capturePixels: async () => new Uint8Array(0),
      dispose: () => undefined,
    };
    const view = createModeler({ backend });
    expect(typeof view.compile).toBe('function');
    view.dispose();
  });
});
