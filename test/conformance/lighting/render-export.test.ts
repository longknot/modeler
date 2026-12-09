import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';

const SOURCE = `
  lightrule L
  startshape S
  rule S { LINETO { x 1 } }
  rule L { LIGHT { x 2 y 3 z 4 R 1 G 0.5 B 0.25 } }
`;

const SOURCE_WITHOUT_LIGHTS = `
  startshape S
  rule S { LINETO { x 1 } }
  rule L { LIGHT { x 2 y 3 z 4 R 1 G 0.5 B 0.25 } }
`;

describe('rendered and exported lights', () => {
  it('[LIGHT-R008] passes lights to rendering and PNG, and leaves STL unchanged', async () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(backend.state.renders[0]?.lights).toEqual([
      { position: [2, 3, 4], color: [1, 0.5, 0.25], radius: 1 },
    ]);

    backend.state.renders.length = 0;
    await view.exportPNG(2, 2);
    expect(backend.state.renders[0]?.lights).toEqual([
      { position: [2, 3, 4], color: [1, 0.5, 0.25], radius: 1 },
    ]);
    const litStl = view.exportSTL();
    view.dispose();

    const plainBackend = fakeBackend();
    const plain = createModeler({ backend: plainBackend });
    expect(plain.compile(SOURCE_WITHOUT_LIGHTS).ok).toBe(true);
    expect(plain.exportSTL()).toEqual(litStl);
    plain.dispose();
  });
});
