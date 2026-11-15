import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

describe('public api playback and export surface', () => {
  it('[API-R004] exposes playback and export methods and defers playback', () => {
    const view = createModeler({ backend: fakeBackend() });

    expectModelerError(() => view.play(), 'API-E003');
    expectModelerError(() => view.pause(), 'API-E003');
    expectModelerError(() => view.seek(0), 'API-E003');
    expectModelerError(() => view.onProgress(() => undefined), 'API-E003');

    expect(typeof view.exportSTL).toBe('function');
    expect(typeof view.exportPNG).toBe('function');
    view.dispose();
  });
});
