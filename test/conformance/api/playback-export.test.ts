import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

describe('public api playback and export surface', () => {
  it('[API-R004] exposes playback and export methods', () => {
    const view = createModeler({ backend: fakeBackend() });

    expectModelerError(() => view.play(), 'API-E004');
    expect(() => view.pause()).not.toThrow();
    expect(() => view.seek(0)).not.toThrow();
    expect(typeof view.onProgress(() => undefined)).toBe('function');

    expect(typeof view.exportSTL).toBe('function');
    expect(typeof view.exportPNG).toBe('function');
    view.dispose();
  });
});
