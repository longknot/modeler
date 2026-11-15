import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from './helpers.js';

describe('public api STL export', () => {
  it('[API-R014] exports the compiled geometry with the EXP layout', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    const bytes = view.exportSTL();
    expect(bytes.length).toBe(84 + 50 * 2);
    const count = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(
      80,
      true,
    );
    expect(count).toBe(2);
    view.dispose();
  });

  it('[API-R014] throws API-E004 before a successful compile', () => {
    const view = createModeler({ backend: fakeBackend() });
    expectModelerError(() => view.exportSTL(), 'API-E004');
    view.dispose();
  });
});
