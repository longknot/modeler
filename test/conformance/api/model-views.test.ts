import { expect, it, vi } from 'vitest';
import { RenderError, attachFirstPersonControls, attachOrbitControls } from '../../../src/index.js';
import { ManualScheduler } from '../animation/retained-helpers.js';
import { fakeCanvas } from '../render/helpers.js';
import { fakeBackend } from './helpers.js';
import { bound, failure, linkage, value } from './model-fixtures.js';

it('[API-R091] checks capacity and cleans up admission upload and render failures', () => {
  const model = bound(linkage);
  const tiny = {
    ...fakeBackend(),
    getCapabilities: () =>
      ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'raster',
        supportedFeatures: [],
        enabledFeatures: [],
        maxBones: 1,
      }) as const,
  };
  expect(model.attach({ backend: tiny })).toMatchObject(failure('ANIM-E005'));
  expect(tiny.state.disposals).toBe(1);
  for (const method of ['upload', 'render'] as const) {
    const backend = fakeBackend({ disposeError: Error('cleanup') });
    backend[method] = () => {
      throw new RenderError('RND-E008', method);
    };
    expect(model.attach({ backend })).toEqual({
      ok: false,
      diagnostics: [{ code: 'RND-E008', message: method }],
    });
    expect(backend.state.disposals).toBe(1);
  }
  const unavailable = fakeBackend({ available: false });
  const view = value(model.attach({ backend: unavailable }));
  expect(unavailable.state.renders).toHaveLength(0);
  view.dispose();
  value(model.attach({ backend: fakeBackend() })).dispose();
  model.dispose();
});
it('[API-R092] isolates views and accepts both control helpers', async () => {
  const model = bound(`${linkage}
param live float X = 0 [-10,10]
param live float Z = 0 [-10,10]
param live float Heading = 0 [-180,180]
param live float Pitch = 0 [-80,80]`);
  const left = fakeBackend();
  const right = fakeBackend();
  const scheduler = new ManualScheduler();
  const a = value(model.attach({ backend: left, scheduler }));
  const b = value(model.attach({ backend: right }));
  const element = Object.assign(fakeCanvas().asCanvas(), {
    ownerDocument: new EventTarget(),
    style: {},
    getAttribute: () => null,
    setAttribute: vi.fn(),
    removeAttribute: vi.fn(),
  });
  attachOrbitControls(a, element)();
  attachFirstPersonControls(a, element, { scheduler })();
  b.seek(0.25);
  b.setLiveParams({ Lift: -0.5 });
  const peer = () =>
    structuredClone([b.getCameraPose(), b.getLiveParams(), b.getAnchors(), right.state.renders]);
  const before = peer();
  a.batch(() => {
    a.seek(0.5);
    a.setCamera({ position: [1, 2, 6], target: [0, 0, 0] });
    a.setLiveParams({ Lift: 0.75 });
  });
  expect(a.getCameraPose()).not.toEqual(b.getCameraPose());
  expect(a.getAnchor('live')?.position[1]).toBeCloseTo(0.75);
  expect(b.getAnchor('live')?.position[1]).toBeCloseTo(-0.5);
  expect(model.sample().anchors?.find((f) => f.name === 'live')?.position[1]).toBe(0);
  expect(left.state.uploads).toHaveLength(1);
  expect(right.state.uploads).toHaveLength(1);
  a.dispose();
  expect(peer()).toEqual(before);
  b.seek(0.5);
  expect(b.getAnchor('end')?.position[0]).toBeCloseTo(-1);
  b.dispose();
  const gl = value(
    await model.attachAsync({ element: fakeCanvas().asCanvas(), backend: 'webgl2' }),
  );
  expect(gl.technology).toBe('webgl2');
  gl.dispose();
  model.dispose();
});
