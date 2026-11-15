import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

const MAIN = 'startshape MOD\nimport "mod"';
const MODULE = 'rule MOD { VERTEX }';

describe('public api module resolver', () => {
  it('[API-R017] resolves imports through ModelerOptions.resolver', () => {
    const calls: string[] = [];
    const view = createModeler({
      backend: fakeBackend(),
      resolver: {
        resolve(spec) {
          calls.push(spec);
          return spec === 'mod' ? MODULE : undefined;
        },
      },
    });
    expect(view.compile(MAIN).ok).toBe(true);
    expect(calls).toEqual(['mod']);
    view.dispose();
  });

  it('[API-R017] returns MOD-E001 instead of throwing', () => {
    const missing = createModeler({ backend: fakeBackend() });
    const result = missing.compile(MAIN);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('MOD-E001');
    missing.dispose();

    const throwing = createModeler({
      backend: fakeBackend(),
      resolver: {
        resolve() {
          throw new Error('boom');
        },
      },
    });
    const failed = throwing.compile(MAIN);
    expect(failed.ok).toBe(false);
    if (!failed.ok) expect(failed.diagnostics[0]?.code).toBe('MOD-E001');
    throwing.dispose();
  });

  it('[API-R017] rejects an invalid resolver option', () => {
    expectModelerError(
      () => createModeler({ backend: fakeBackend(), resolver: { resolve: 1 as never } }),
      'API-E004',
    );
  });
});
