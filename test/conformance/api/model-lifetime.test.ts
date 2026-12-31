import Module from 'manifold-3d';
import { afterEach, expect, it, vi } from 'vitest';
import { compileModel } from '../../../src/index.js';
import { fakeCanvas } from '../render/helpers.js';
import { expectModelerError, fakeBackend } from './helpers.js';
import { bound, failure, linkage, platform, ray, value } from './model-fixtures.js';

const solid = `startshape WORLD
rule WORLD { MARK {} }
rule MARK * SITE : project(LAND,0,-1,0) {ANCHOR["mark"] {}}
rule SITE {FRAME {y 4}}
rule LAND = solid(A)
rule A { MOVETO {z -1} LINETO(P) {z 2} }
rule P { VERTEX {x -1 y -1} VERTEX {x -1 y 1} VERTEX {x 1 y 1} VERTEX {x 1 y -1} CLOSE CAP }`;
afterEach(() => {
  vi.unstubAllGlobals();
});
it('[API-R093] shares cold loads and cancels delayed built-in renderer acquisition', async () => {
  const loadManifold = vi.fn(async () => Module()).mockRejectedValueOnce(Error('offline'));
  const model = bound(solid, { solidKernel: 'manifold', loadManifold });
  expect(model.surface('LAND')).toMatchObject(failure('API-E008'));
  expect(loadManifold).not.toHaveBeenCalled();
  expect(await model.surfaceAsync('LAND')).toMatchObject(failure('API-E008'));
  const names = ['LAND'];
  const sample = model.sampleAsync({ captureProjectionTargets: names });
  names.length = 0;
  const surface = model.surfaceAsync('LAND');
  expect(model.sample()).toMatchObject(failure('API-E008'));
  const r = await sample;
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  expect(r.projectionTargets?.get('LAND')).toEqual(value(await surface).getGeometry());
  expect(loadManifold).toHaveBeenCalledTimes(2);
  model.dispose();
  for (const fail of [true, false]) {
    const canvas = fakeCanvas();
    const device = { destroy: vi.fn(), pushErrorScope: vi.fn() };
    const requestDevice = vi.fn(async () => {
      if (fail) throw Error('no device');
      return device;
    });
    vi.stubGlobal('navigator', { gpu: { requestAdapter: async () => ({ requestDevice }) } });
    const m = bound(platform);
    const pending = m.attachAsync({ element: canvas.asCanvas() });
    await Promise.resolve();
    expect(requestDevice).toHaveBeenCalledTimes(1);
    m.dispose();
    expect(await pending).toMatchObject(failure('API-E009'));
    expect(canvas.contextRequests).toEqual([]);
    expect(device.destroy).toHaveBeenCalledTimes(fail ? 0 : 1);
    expect(device.pushErrorScope).not.toHaveBeenCalled();
  }
});
it('[API-R093] stale initialization takes precedence over loader failure', async () => {
  const m = bound(solid, {
    solidKernel: 'manifold',
    loadManifold: async () => {
      throw Error('offline');
    },
  });
  const sample = m.sampleAsync();
  const surface = m.surfaceAsync('LAND');
  m.dispose();
  expect(await sample).toMatchObject({ ...failure('API-E009'), geometry: null, anchors: null });
  expect(await surface).toMatchObject(failure('API-E009'));
});
it('[API-R094] rejects early disposal and expires handles', async () => {
  const m = bound(platform);
  const land = value(m.surface('LAND'));
  const track = value(m.track('SITES'));
  const copy = track.keys();
  const hit = land.raycast(ray);
  const backend = fakeBackend();
  const a = value(m.attach({ backend }));
  expectModelerError(() => m.dispose(), 'API-E004');
  expect(m.sample().ok).toBe(true);
  a.dispose();
  a.dispose();
  expect(backend.state.disposals).toBe(1);
  m.dispose();
  m.dispose();
  for (const call of [
    () => land.getGeometry(),
    () => land.raycast(ray),
    () => track.keys(),
    () => track.sampleTime(-1),
    () => a.getGeometry(),
  ])
    expectModelerError(call, 'API-E001');
  for (const result of [
    m.track(''),
    m.surface('LAND'),
    m.sample(),
    m.attach({ backend }),
    await m.surfaceAsync('LAND'),
    await m.sampleAsync(),
    await m.attachAsync({ element: fakeCanvas().asCanvas() }),
  ])
    expect(result).toMatchObject(failure('API-E001'));
  expect(copy[0]?.position[1]).toBe(5);
  expect(hit?.distance).toBe(5);
});
it('[API-R095] distinguishes misses diagnostic results and typed errors', () => {
  expect(compileModel(linkage, { time: 1 } as never)).toMatchObject(failure('API-E004'));
  const m = bound(`${linkage}
rule BAD = connect(DRIVER,GUIDE,.25)`);
  const bad = value(m.track('BAD'));
  expectModelerError(() => bad.sampleTime(0), 'ANIM-E008');
  expectModelerError(() => bad.closestPoint([0, 0, 0]), 'ANIM-E008');
  expect(bad.sampleTime(0.5)?.position[0]).toBeCloseTo(-0.25);
  for (const run of [
    () => bad.firstIntersection([0, 0, 0], -1),
    () => bad.closestPoint([0, 0, Number.NaN]),
    () => bad.sampleTime(Number.POSITIVE_INFINITY),
    () => bad.sampleTime(-1),
  ])
    expectModelerError(run, 'API-E004');
  for (const result of [
    m.track(''),
    m.surface(''),
    m.sample({ time: Number.NaN }),
    m.sample({ params: {} } as never),
    m.sample({ captureProjectionTargets: Array(1) }),
    m.attach({ backend: fakeBackend(), params: {} } as never),
  ])
    expect(result).toMatchObject(failure('API-E004'));
  m.dispose();
});
