import { expect, it } from 'vitest';
import { type ProjectionOptions, createModeler } from '../../../src/index.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from '../api/helpers.js';
import { createCameraHarness } from './helpers.js';

const lens = `${TRIANGLE_SOURCE}
param live float Lens = 70 [1,179]
fov $Lens`;

it('[CAM-R053] snapshots a partial lens and validates the merged clipping range atomically', () => {
  const { view, backend } = createCameraHarness();
  const options = { fov: 55, near: 0.1, far: 600 };
  view.setProjection(options);
  options.near = 400;
  view.setProjection({ far: 200 });
  view.setProjection({ near: 300, far: 900 });
  const previous = view.getCamera();
  expect(previous).toMatchObject({ near: 300, far: 900, fov: (55 * Math.PI) / 180 });
  expect(backend.state.renders).toHaveLength(4);
  view.setProjection({});
  for (const bad of [
    null,
    8,
    [],
    { zoom: 2 },
    { near: undefined },
    { fov: null },
    { far: '900' },
    { fov: 0 },
    { fov: 180 },
    { fov: Number.NaN },
    { near: 0 },
    { near: -2 },
    { near: 901 },
    { far: 300 },
    { near: Number.NaN },
    { far: Number.POSITIVE_INFINITY },
    { fov: 75, far: 2 },
    { near: 1, far: 1e9 },
    { near: 1, far: 1 + 1e-10 },
    { near: 1e38, far: 1.1e38 },
    { near: 1e-50, far: 1e-49 },
  ])
    expectModelerError(() => view.setProjection(bad as ProjectionOptions), 'API-E004');
  expect(view.getCamera()).toEqual(previous);
  expect(backend.state.renders).toHaveLength(4);
  view.dispose();
  expectModelerError(() => view.setProjection({}), 'API-E001');
});

it('[CAM-R053] rolls back a failed redraw and reset', () => {
  const { view, backend } = createCameraHarness();
  view.setProjection({ fov: 80, near: 1, far: 20 });
  const previous = view.getCamera();
  backend.setRenderError(Error('lost'));
  expect(() => view.setProjection({ fov: 50, near: 0.1, far: 200 })).toThrow('lost');
  expect(view.getCamera()).toEqual(previous);
  expect(() => view.resetCamera()).toThrow('lost');
  expect(view.getCamera()).toEqual(previous);
  view.dispose();
});

it('[CAM-R054] keeps live lens precedence and independent camera and projection lifetimes', async () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const options: ProjectionOptions = { near: 0.1, far: 600, fov: 90 };
  view.setProjection(options);
  expect(view.compile('startshape').ok).toBe(false);
  expect(view.getCamera()).toMatchObject({ near: 0.1, far: 600, fov: Math.PI / 2 });
  expect(view.compile(lens).ok).toBe(true);
  expect(view.getCamera()).toMatchObject({ near: 0.01, far: 20000, fov: (70 * Math.PI) / 180 });
  view.setProjection({ near: 0.1, far: 600 });
  view.setLiveParams({ Lens: 45 });
  expect(view.getCamera().fov).toBeCloseTo(Math.PI / 4);
  view.setFov(90);
  view.setProjection({ near: 0.5 });
  view.setCamera({ position: [0, 0, 20], target: [0, 0, 0] });
  view.clearCamera();
  view.pan(0.02, 0.01);
  view.zoom(0.2);
  view.setLiveParams({ Lens: 60 });
  expect(view.getCamera()).toMatchObject({ near: 0.5, far: 600, fov: Math.PI / 2 });
  view.resetCamera();
  expect(view.getCamera()).toMatchObject({ near: 0.01, far: 20000, fov: Math.PI / 3 });
  view.setCamera({ position: [0, 0, 20], target: [0, 0, 0] });
  view.setProjection(options);
  view.setParams({}); // The next scene does not declare the previous live Lens parameter.
  expect((await view.compileAsync(TRIANGLE_SOURCE)).ok).toBe(true);
  expect(view.getCamera()).toMatchObject({ near: 0.01, far: 20000, fov: (40 * Math.PI) / 180 });
  expect(view.getCameraPose().position).toEqual([0, 0, 20]);
  view.dispose();
});

it('[CAM-R055] clips the authored camera and override consistently in queries and PNG', async () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(`${TRIANGLE_SOURCE}\ncamerarule EYE\nrule EYE {FRAME {z -4}}`).ok).toBe(true);
  view.resize(800, 400, 2);
  view.setProjection({ near: 2, far: 6, fov: 90 });
  expect(view.project([0, 0, -3])?.visible).toBe(false);
  expect(view.project([0, 0, 0])?.visible).toBe(true);
  expect(view.project([0, 0, 3])?.visible).toBe(false);
  expect(view.project([0, 0, -2])?.depth).toBeCloseTo(0);
  expect(view.project([0, 0, 2])?.depth).toBeCloseTo(1);
  view.setCamera({ position: [0, 0, 0], target: [0, 0, -1] });
  expect(view.project([0, 0, -1])?.visible).toBe(false);
  expect(view.project([0, 0, -4])?.visible).toBe(true);
  expect(view.project([0, 0, -7])?.visible).toBe(false);
  expect(view.screenRay(400, 0).direction[1]).toBeCloseTo(Math.SQRT1_2);
  expect(view.unprojectToPlane(400, 200, { normal: [0, 0, 1], offset: 7 })?.[2]).toBeCloseTo(-7);
  const preview = backend.state.renders.at(-1);
  await view.exportPNG(4, 4);
  const m = backend.state.renders.at(-2)?.viewProjection;
  expect(m?.[0]).toBeCloseTo(1);
  expect(m?.[10]).toBeCloseTo(-2);
  expect(m?.[14]).toBeCloseTo(-6);
  expect(preview?.viewProjection[0]).toBeCloseTo(0.5);
  expect(backend.state.renders.at(-1)).toEqual(preview);
  view.dispose();
});

it('[CAM-R056] batches lens edits and preserves pose, time, exports and resident buffers', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(`${TRIANGLE_SOURCE}\nduration 2`).ok).toBe(true);
  view.seek(1);
  const pose = view.getCameraPose();
  const stl = view.exportSTL();
  const progress: number[] = [];
  view.onProgress((t) => progress.push(t));
  const count = backend.state.renders.length;
  view.batch(() => {
    view.setProjection({ near: 0.1, far: 6 });
    expect(view.project([0, 0, 0])?.visible).toBe(false);
    view.setProjection({ far: 600 });
    view.setFov(55);
    expect(view.project([0, 0, 0])?.visible).toBe(true);
    expect(backend.state.renders).toHaveLength(count);
  });
  expect(backend.state.renders).toHaveLength(count + 1);
  expect(backend.state.renders.at(-1)?.time).toBe(1);
  expect(view.getCameraPose()).toEqual(pose);
  expect(view.exportSTL()).toEqual(stl);
  expect(backend.state.uploads).toHaveLength(1);
  expect(progress).toEqual([]);
  view.dispose();
});
