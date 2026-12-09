import { describe, expect, it } from 'vitest';

import { createModeler } from '../../../src/index.js';
import { fakeBackend } from './helpers.js';

const SOURCE = `
  startshape S
  lightrule L
  duration 1
  fps 10
  maxiter 10
  rule S { VERTEX }
  rule L : PATH { LIGHT { R 1 } }
  rule PATH fps 10 { 2/2*{x 1} FRAME{} }
`;

describe('public api lights', () => {
  it('[API-R020] refreshes RenderFrame.lights on compile and seek', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);
    expect(backend.state.renders[0]?.lights).toEqual([
      { position: [0.5, 0, 0], color: [1, 0, 0], radius: 1 },
    ]);

    view.seek(0.05);
    expect(backend.state.renders.at(-1)?.lights).toEqual([
      { position: [0.75, 0, 0], color: [1, 0, 0], radius: 1 },
    ]);
    view.dispose();
  });
});
