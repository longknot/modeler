import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeBackend } from './helpers.js';

describe('public api params', () => {
  it('[API-R003] exposes typed params and presets accessors', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.getParams()).toEqual([]);
    expect(view.getPresets()).toEqual({});
    expect(view.getParamValues()).toEqual({});
    view.setParams({ speed: 2, enabled: true, label: 'fast' });
    expect(view.getParamValues()).toEqual({ speed: 2, enabled: true, label: 'fast' });
    view.dispose();
  });
});
