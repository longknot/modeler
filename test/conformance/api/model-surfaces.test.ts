import { afterEach, expect, it, vi } from 'vitest';
import * as surface from '../../../src/api/surface.js';
import * as geometry from '../../../src/geometry/index.js';
import { compileGeometry } from '../../../src/index.js';
import { fakeBackend } from './helpers.js';
import { bound, failure, platform, ray, value } from './model-fixtures.js';

afterEach(() => {
  vi.restoreAllMocks();
});
it('[API-R084] matches isolated geometry and detached hits', () => {
  const model = bound(platform);
  const ref = compileGeometry(platform, { captureProjectionTargets: ['LAND'] });
  if (!ref.ok) throw Error('reference failed');
  const land = value(model.surface('LAND'));
  const copy = land.getGeometry();
  expect(copy).toEqual(ref.projectionTargets?.get('LAND'));
  copy.positions.fill(12);
  const hit = land.raycast(ray);
  expect(hit?.distance).toBe(5);
  expect(land.closestPoint([0, 2, 0])?.distance).toBe(2);
  expect(land.raycast(ray, { maxDistance: 4 })).toBeNull();
  expect(land.getGeometry()).toEqual(ref.projectionTargets?.get('LAND'));
  expect(model.sample().anchors?.map((a) => a.position[1])).toEqual([2, 0]);
  expect(value(model.surface('EMPTY')).raycast(ray)).toBeNull();
  expect(value(model.surface('OTHER')).getGeometry().positions.length).toBeGreaterThan(0);
  expect(model.surface('MARK')).toMatchObject(failure('EVAL-E013'));
  model.dispose();
});
it('[API-R085] shares lazy builds in either order and retries failures', async () => {
  const index = vi.spyOn(surface, 'createSurfaceIndex');
  const build = vi.spyOn(geometry, 'buildGeometry');
  for (const hostFirst of [true, false]) {
    // Count only the isolated mesh. The visible call builds separate triangles.
    const model = bound(platform.replace('LAND["platform"] {y 2}', ''));
    index.mockClear();
    build.mockClear();
    if (hostFirst) {
      const land = value(model.surface('LAND'));
      land.getGeometry();
      expect(() => land.raycast({ ...ray, direction: [0, 0, 0] })).toThrow();
      expect(index).not.toHaveBeenCalled();
    }
    const a = value(model.attach({ backend: fakeBackend() }));
    const b = value(model.attach({ backend: fakeBackend() }));
    const land = value(await model.surfaceAsync('LAND'));
    expect(land.raycast(ray)?.distance).toBe(5);
    expect(model.sample().ok).toBe(true);
    expect(index).toHaveBeenCalledTimes(1);
    expect(build.mock.calls.filter(([s]) => s.commands.length === 3)).toHaveLength(1);
    a.dispose();
    b.dispose();
    model.dispose();
  }
  const model = bound(platform);
  build.mockReturnValueOnce({
    ok: false,
    buffers: null,
    diagnostics: [{ code: 'GEO-E004', message: 'failed' }],
  });
  expect(model.surface('LAND')).toMatchObject(failure('GEO-E004'));
  expect(value(model.surface('LAND')).raycast(ray)?.distance).toBe(5);
  model.dispose();
});
