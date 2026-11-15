import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from './helpers.js';

describe('public api backend injection', () => {
  it('[API-R012] uses an injected backend without reading the element', () => {
    const backend = fakeBackend();
    let touched = false;
    const element = new Proxy(
      {},
      {
        get() {
          touched = true;
          throw new Error('element was read');
        },
      },
    );

    const view = createModeler({
      element: element as unknown as HTMLElement,
      backend,
    });
    expect(touched).toBe(false);
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    expect(touched).toBe(false);
    expect(backend.state.uploads).toHaveLength(1);
    expect(backend.state.renders).toHaveLength(1);
    view.dispose();
  });

  it('[API-R012] rejects a structurally invalid backend as API-E004', () => {
    expectModelerError(
      () =>
        createModeler({
          backend: {
            resize: () => undefined,
            upload: () => undefined,
            render: () => undefined,
            isAvailable: () => true,
            dispose: () => undefined,
          } as never,
        }),
      'API-E004',
    );
  });
});
