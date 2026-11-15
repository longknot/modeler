import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

describe('public api post-dispose', () => {
  it('[API-R005] throws API-E001 for every method after disposal', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    view.dispose();
    view.dispose();

    expectModelerError(() => view.compile('startshape S'), 'API-E001');
    expectModelerError(() => view.play(), 'API-E001');
    expectModelerError(() => view.pause(), 'API-E001');
    expectModelerError(() => view.seek(0), 'API-E001');
    expectModelerError(() => view.onProgress(() => undefined), 'API-E001');
    expectModelerError(() => view.getParams(), 'API-E001');
    expectModelerError(() => view.getPresets(), 'API-E001');
    expectModelerError(() => view.getParamValues(), 'API-E001');
    expectModelerError(() => view.setParams({ a: 1 }), 'API-E001');
    expectModelerError(() => view.exportSTL(), 'API-E001');
    expectModelerError(() => view.exportPNG(1, 1), 'API-E001');
    expectModelerError(() => view.compile(null as never), 'API-E001');
    expectModelerError(() => view.setParams({ bad: null as never }), 'API-E001');
    expectModelerError(() => view.exportPNG(0, 0), 'API-E001');
    expect(backend.state.disposals).toBe(1);
  });
});
