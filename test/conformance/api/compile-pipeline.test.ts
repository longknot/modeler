import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { cameraFrame, createDefaultCamera } from '../../../src/camera/index.js';
import { RenderError, createModeler } from '../../../src/index.js';
import {
  EMPTY_GEOMETRY_SOURCE,
  TRIANGLE_SOURCE,
  expectModelerError,
  fakeBackend,
  identityValues,
} from './helpers.js';

describe('public api compile pipeline', () => {
  it('[API-R013] uploads once and renders one camera frame', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    const result = view.compile(TRIANGLE_SOURCE);

    expect(result.ok).toBe(true);
    expect(backend.state.uploads).toHaveLength(1);
    expect(backend.state.renders).toHaveLength(1);
    const frame = backend.state.renders[0];
    const expected = cameraFrame(createDefaultCamera(), 1);
    expect(Array.from(frame?.viewProjection ?? [])).toEqual(Array.from(expected.viewProjection));
    expect(frame?.bones).toHaveLength(1);
    expect(Array.from(frame?.bones?.[0] ?? [])).toEqual(identityValues());
    expect(frame?.cameraPosition).toEqual([0, 0, 10]);
    expect(frame?.lights).toBeUndefined();
    view.dispose();
  });

  it('[API-R013] skips rendering when the backend is unavailable', () => {
    const backend = fakeBackend({ available: false });
    const view = createModeler({ backend });
    const result = view.compile(TRIANGLE_SOURCE);
    expect(result.ok).toBe(true);
    expect(backend.state.uploads).toHaveLength(0);
    expect(backend.state.renders).toHaveLength(0);
    view.dispose();
  });

  it('[API-R013] mulberry32 reproduces the documented seed-0 stream', () => {
    const rng = createMulberry32();
    rng.reset(0);
    expect([rng.next(), rng.next(), rng.next(), rng.next(), rng.next()]).toEqual([
      0.26642920868471265, 0.0003297457005828619, 0.2232720274478197, 0.1462021479383111,
      0.46732782293111086,
    ]);
    rng.reset(0);
    expect(rng.next()).toBe(0.26642920868471265);
  });

  it('[API-R013] produces identical buffers for repeated compiles', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    const first = view.exportSTL();
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    const second = view.exportSTL();
    expect(Array.from(second)).toEqual(Array.from(first));
    view.dispose();
  });

  it('[API-R013] reports static evaluator diagnostics for an empty scene', () => {
    const view = createModeler({ backend: fakeBackend() });
    const result = view.compile('');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E001');
    expectModelerError(() => view.exportSTL(), 'API-E004');
    view.dispose();
  });

  it('[API-R013][API-R014] failed compiles clear the compiled state', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(EMPTY_GEOMETRY_SOURCE).ok).toBe(true);
    expect(view.exportSTL().length).toBe(84);
    expect(view.compile('rule SCENE {').ok).toBe(false);
    expectModelerError(() => view.exportSTL(), 'API-E004');
    view.dispose();
  });

  it('[API-R013][API-R014] preserves compiled state after a backend RenderError', () => {
    const backend = fakeBackend({ renderError: new RenderError('RND-E003', 'boom') });
    const view = createModeler({ backend });
    expect(() => view.compile(TRIANGLE_SOURCE)).toThrowError(RenderError);
    expect(view.exportSTL().length).toBe(184);
    view.dispose();
  });

  it('[API-R013][API-R014] preserves compiled state after an invalid compile argument', () => {
    const view = createModeler({ backend: fakeBackend() });
    expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
    const before = view.exportSTL();
    expectModelerError(() => view.compile(null as never), 'API-E004');
    expect(Array.from(view.exportSTL())).toEqual(Array.from(before));
    view.dispose();
  });
});
