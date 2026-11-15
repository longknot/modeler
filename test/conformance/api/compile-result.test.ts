import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, fakeBackend } from './helpers.js';

describe('public api compile result', () => {
  it('[API-R008] returns ok=true for valid source', () => {
    const view = createModeler({ backend: fakeBackend() });
    const result = view.compile(TRIANGLE_SOURCE);
    expect(result).toEqual({ ok: true, diagnostics: [] });
    view.dispose();
  });

  it('[API-R008] returns parser diagnostics without throwing', () => {
    const view = createModeler({ backend: fakeBackend() });
    const result = view.compile('rule SCENE {');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics.length).toBeGreaterThan(0);
      expect(result.diagnostics[0]?.code).toMatch(/^LANG-E\d{3}$/);
    }
    view.dispose();
  });

  it('[API-R008] returns expression diagnostics without throwing', () => {
    const view = createModeler({ backend: fakeBackend() });
    const result = view.compile('isosurface S { function { 1 + } }');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]?.code).toMatch(/^EXPR-E\d{3}$/);
    }
    view.dispose();
  });

  it('[API-R008] returns evaluator diagnostics without throwing', () => {
    const view = createModeler({ backend: fakeBackend() });
    const result = view.compile('rule SCENE { VERTEX }');
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.diagnostics[0]?.code).toBe('EVAL-E001');
    }
    view.dispose();
  });
});
