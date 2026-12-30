import { expect, it } from 'vitest';
import { type CameraInput, type CameraPose, createModeler } from '../../../src/index.js';
import { rotateVector } from '../../../src/math/quaternions.js';
import { ManualScheduler } from '../animation/retained-helpers.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from '../api/helpers.js';
import { createCameraHarness } from './helpers.js';

const chase = { position: [4, 3, 8], target: [1, 3, 4] } as const;
const live = `startshape S
param live float X = 0 [-10,10]
camerarule EYE
rule EYE { FRAME { x $X z -6 } }
rule S { VERTEX {} VERTEX { x 1 } VERTEX { y 1 } }`;

function vector(a: readonly number[], b: readonly number[]) {
  expect(a).toHaveLength(b.length);
  for (const [i, n] of b.entries()) expect(a[i]).toBeCloseTo(n, 6);
}

it('[CAM-R048] aims with default, vertical and custom up axes and snapshots quaternion input', () => {
  const { view } = createCameraHarness();
  view.setCamera(chase);
  const pose: CameraPose = view.getCameraPose();
  vector(rotateVector(pose.orientation, [0, 0, 1]), [-0.6, 0, -0.8]);
  vector(rotateVector(pose.orientation, [0, 1, 0]), [0, 1, 0]);
  view.setCamera({ position: [0, 5, 0], target: [0, 0, 0] });
  vector(view.screenRay(0.5, 0.5).direction, [0, -1, 0]);
  vector(rotateVector(view.getCameraPose().orientation, [0, 1, 0]), [0, 0, 1]);
  view.setCamera({ position: [4, 3, 8], target: [1, 3, 4], up: [4, 0, -3] });
  vector(rotateVector(view.getCameraPose().orientation, [0, 1, 0]), [0.8, 0, -0.6]);
  // A nearly parallel up hint must not skew the forward axis.
  view.setCamera({ position: [0, 0, 0], target: [1, 2, 3], up: [1 + 6e-12, 2, 3] });
  vector(
    view.screenRay(0.5, 0.5).direction,
    [1, 2, 3].map((n) => n / Math.sqrt(14)),
  );
  const position: [number, number, number] = [3, 0, -5];
  const orientation: [number, number, number, number] = [0, 0, 1e308, 1e308];
  view.setCamera({ position, orientation });
  position[0] = 0;
  orientation[2] = 0;
  expect(view.getCameraPose().position).toEqual([3, 0, -5]);
  vector(view.getCameraPose().orientation, [0, 0, Math.SQRT1_2, Math.SQRT1_2]);
  expect(view.project([2, 0, 0])?.y).toBeLessThan(0.5);
  view.setCamera({ position: [0, 0, 1e17], orientation: [0, 1, 0, 0] });
  vector(view.screenRay(0.5, 0.5).direction, [0, 0, -1]);
  view.dispose();
});

it('[CAM-R048] rejects ambiguous, malformed and degenerate poses atomically', () => {
  const { view, backend } = createCameraHarness();
  view.setCamera(chase);
  const pose = view.getCameraPose();
  const renders = backend.state.renders.length;
  for (const input of [
    null,
    {},
    { position: [1, 2, 3] },
    { ...chase, orientation: [0, 0, 0, 1] },
    { ...pose, up: [0, 1, 0] },
    { ...chase, position: [0, 0] },
    { ...chase, position: [0, 0, 1e50] },
    { ...chase, target: [0, 1, Number.NaN] },
    { ...chase, up: [0, 0, 0] },
    { ...chase, target: chase.position },
    { ...chase, up: [3, 0, 4] },
    { ...pose, orientation: Array(4) },
    { ...pose, orientation: [0, 0, 0, 1e-12] },
    { ...pose, orientation: [0, 0, 0, Number.POSITIVE_INFINITY] },
  ])
    expectModelerError(() => view.setCamera(input as CameraInput), 'API-E004');
  expect(view.getCameraPose()).toEqual(pose);
  expect(backend.state.renders).toHaveLength(renders);
  view.dispose();
});

it('[CAM-R049] reports the resolved eye and orientation as a detached reusable pose', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.getCameraPose()).toEqual({ position: [0, 0, 10], orientation: [0, 1, 0, 0] });
  expect(view.compile(TRIANGLE_SOURCE).ok).toBe(true);
  view.orbit(0.15, -0.3);
  view.pan(0.02, 0.07);
  view.zoom(0.45);
  const ray = view.screenRay(0.5, 0.5);
  const pose = view.getCameraPose();
  vector(pose.position, ray.origin);
  vector(rotateVector(pose.orientation, [0, 0, 1]), ray.direction);
  view.setCamera(pose);
  const snapshot = view.getCameraPose();
  Reflect.set(snapshot.position, 0, 999);
  Reflect.set(snapshot.orientation, 1, 999);
  vector(view.screenRay(0.5, 0.5).direction, ray.direction);
  vector(view.screenRay(0.5, 0.5).origin, ray.origin);
  view.dispose();
});

it('[CAM-R050] freezes controls, follows time underneath the override and restores saved interactions', () => {
  const backend = fakeBackend();
  const scheduler = new ManualScheduler();
  const view = createModeler({ backend, scheduler });
  const source = `startshape S
duration 2
fps 1
camerarule EYE
cameratarget AIM
rule EYE { FRAME {z -4} FRAME {x 2} }
rule AIM { FRAME {} FRAME {x 2} }
rule S { LINETO {x 1} }`;
  view.orbit(0.2, 0);
  view.zoom(0.1);
  view.pan(0.1, 0);
  const controls = view.getCamera();
  view.setCamera(chase);
  expect(view.compile(source).ok).toBe(true);
  expect(backend.state.renders[0]?.cameraPosition).toEqual(chase.position);
  view.orbit(1, 1);
  view.pan(0.5, 0.5);
  view.zoom(2);
  expect(backend.state.renders).toHaveLength(1);
  expect(view.getCamera()).toEqual(controls);
  view.seek(0.25);
  view.play();
  scheduler.advance(250);
  view.pause();
  expect(backend.state.renders.at(-1)?.time).toBeCloseTo(0.5);
  expect(view.getCameraPose().position).toEqual(chase.position);
  view.clearCamera();
  const restored = view.getCameraPose();
  vector(restored.position, view.screenRay(0.5, 0.5).origin);
  vector(rotateVector(restored.orientation, [0, 0, 1]), view.screenRay(0.5, 0.5).direction);
  expect(view.getCamera()).toEqual(controls);
  const count = backend.state.renders.length;
  view.clearCamera();
  expect(backend.state.renders).toHaveLength(count);
  view.setCamera(chase);
  view.setFov(75);
  view.resetCamera();
  expect(view.getCameraPose().position).toEqual([1, 0, -4]);
  expect(view.getCamera().fov).toBeCloseTo((40 * Math.PI) / 180);
  view.dispose();
  for (const fn of [
    () => view.setCamera(chase),
    () => view.clearCamera(),
    () => view.getCameraPose(),
  ])
    expectModelerError(fn, 'API-E001');
});

it('[CAM-R050] restores the override when an immediate redraw fails', () => {
  const { view, backend } = createCameraHarness();
  view.orbit(0.1, 0.3);
  view.setFov(75);
  const controls = view.getCamera();
  view.setCamera(chase);
  const pose = view.getCameraPose();
  backend.setRenderError(Error('lost'));
  expect(() => view.clearCamera()).toThrow('lost');
  expect(() => view.setCamera({ ...chase, position: [1, 2, 3] })).toThrow('lost');
  expect(view.getCameraPose()).toEqual(pose);
  expect(() => view.resetCamera()).toThrow('lost');
  expect(view.getCameraPose()).toEqual(pose);
  expect(view.getCamera()).toEqual(controls);
  view.dispose();
});

it('[CAM-R051] shares the camera across projection, picking, resize and PNG', async () => {
  const { view, backend } = createCameraHarness();
  view.setFov(90);
  view.setCamera(chase);
  view.resize(800, 400);
  const point = view.project(chase.target);
  expect(point?.x).toBeCloseTo(400, 3);
  expect(point?.y).toBeCloseTo(200, 3);
  vector(view.screenRay(400, 200).direction, [-0.6, 0, -0.8]);
  vector(view.unprojectToPlane(400, 200, { normal: [0, 0, 1], offset: -4 }) ?? [], chase.target);
  const preview = backend.state.renders.at(-1);
  await view.exportPNG(4, 4);
  const png = backend.state.renders.at(-2);
  expect(png?.cameraPosition).toEqual(chase.position);
  expect(png?.viewProjection[0]).toBeCloseTo(0.8);
  expect(preview?.viewProjection[0]).toBeCloseTo(0.4);
  expect(backend.state.renders.at(-1)).toEqual(preview);
  view.clearCamera();
  expect(view.getCamera().fov).toBeCloseTo(Math.PI / 2);
  view.dispose();
});

it('[CAM-R049] [CAM-R052] shares a redraw with pending live edits and retains the mesh', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(live).ok).toBe(true);
  const stl = view.exportSTL();
  const glb = view.exportGLB();
  const progress: number[] = [];
  view.onProgress((t) => progress.push(t));
  view.batch(() => {
    view.setLiveParams({ X: 2 });
    expect(view.getCameraPose().position).toEqual([2, 0, -6]);
    view.setCamera(chase);
    expect(view.project(chase.target)?.x).toBeCloseTo(0.5);
    expect(backend.state.renders).toHaveLength(1);
  });
  expect(backend.state.renders).toHaveLength(2);
  expect(backend.state.renders.at(-1)?.cameraPosition).toEqual(chase.position);
  expect(view.exportSTL()).toEqual(stl);
  expect(view.exportGLB()).toEqual(glb);
  view.clearCamera();
  expect(view.getCameraPose().position).toEqual([2, 0, -6]);
  expect(backend.state.uploads).toHaveLength(1);
  expect(progress).toEqual([]);
  view.dispose();
});
