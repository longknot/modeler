import { describe, expect, it } from 'vitest';

import { ModelerError, createModeler } from '../../../src/index.js';
import { fakeCanvas } from '../render/helpers.js';
import { expectModelerError, fakeBackend } from './helpers.js';

describe('public api errors', () => {
  it('[API-R009] constructs synchronously', () => {
    const result = createModeler({ backend: fakeBackend() }) as unknown;
    expect(result).not.toBeInstanceOf(Promise);
    expect(result).not.toBeNull();
    (result as { dispose(): void }).dispose();
  });

  it('[API-R009] rejects a missing host without a backend as API-E002', () => {
    expectModelerError(() => createModeler({}), 'API-E002');
    expectModelerError(
      () => createModeler({ element: { width: 0, height: 0 } as unknown as HTMLElement }),
      'API-E002',
    );
  });

  it('[API-R009] rejects invalid options and params as API-E004', () => {
    expectModelerError(() => createModeler(null as never), 'API-E004');
    expectModelerError(() => createModeler({ backend: {} as never }), 'API-E004');
    expectModelerError(
      () => createModeler({ backend: fakeBackend(), params: { bad: null as never } }),
      'API-E004',
    );
    expect(() => createModeler({ backend: fakeBackend() })).not.toThrow();
  });

  it('[API-R009] rejects a non-string compile source as API-E004', () => {
    const view = createModeler({ backend: fakeBackend() });
    expectModelerError(() => view.compile(42 as never), 'API-E004');
    view.dispose();
  });

  it('[API-R009] wraps backend creation failure as API-E005 with the renderer code', () => {
    const canvas = fakeCanvas();
    canvas.setContextAvailable(false);
    try {
      createModeler({ element: canvas.asCanvas() });
      throw new Error('expected a failure');
    } catch (error) {
      expect(error).toBeInstanceOf(ModelerError);
      expect((error as ModelerError).code).toBe('API-E005');
      expect((error as ModelerError).message).toContain('RND-E001');
    }
  });

  it('[API-R009] dispose swallows backend disposal failures', () => {
    const backend = fakeBackend({ disposeError: new Error('backend dispose failed') });
    const view = createModeler({ backend });
    expect(() => view.dispose()).not.toThrow();
    expect(backend.state.disposals).toBe(1);
  });

  it('[API-R009] accepts non-plain option objects and callable backends', () => {
    const backend = Object.assign(() => undefined, {
      resize: () => undefined,
      upload: () => undefined,
      render: () => undefined,
      isAvailable: () => false,
      capturePixels: async () => new Uint8Array(0),
      dispose: () => undefined,
    });
    class Options {
      readonly backend = backend;
    }
    const view = createModeler(new Options() as never);
    expect(typeof view.compile).toBe('function');
    view.dispose();
  });

  it('[API-R009] identifies ModelerError by class and code', () => {
    try {
      createModeler({});
      throw new Error('expected a failure');
    } catch (error) {
      expect(error).toBeInstanceOf(ModelerError);
      expect((error as ModelerError).code).toBe('API-E002');
    }
  });
});
