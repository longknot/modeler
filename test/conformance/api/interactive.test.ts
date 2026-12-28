import { expect, it } from 'vitest';
import { Uniforms } from '../../../src/api/uniforms.js';
import { type ShaderUniforms, createModeler } from '../../../src/index.js';
import { postWGSL } from '../../../src/render/effect-shaders.js';
import { snapshotFrame } from '../../../src/render/validation.js';
import { TRIANGLE_SOURCE, expectModelerError, fakeBackend } from './helpers.js';

const live = `startshape S
param live float X = 0 [-10,10]
camerarule EYE
rule EYE { FRAME { x $X z -6 } }
rule S { VERTEX {} VERTEX { x 1 } VERTEX { y 1 } }`;

function setup() {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.resize(800, 400, 2);
  expect(view.compile(live).ok).toBe(true);
  return { view, backend };
}
it('[CAM-R045] projects the resolved camera', () => {
  const { view, backend } = setup();
  expect(view.project([0, 0, 0])).toMatchObject({ x: 400, y: 200, visible: true });
  expect(view.project([0, 0, -8])).toBeNull();
  expect(view.project([50, 0, 0])?.visible).toBe(false);
  expect(view.project([0, 1, 0])?.y).toBeLessThan(200);
  view.batch(() => {
    view.setLiveParams({ X: 2 });
    const q = view.project([2, 0, 0]);
    expect(q?.x).toBeCloseTo(400);
    expect(q?.depth).toBeGreaterThan(0);
    expect(q?.depth).toBeLessThan(1);
    expect(backend.state.renders).toHaveLength(1);
  });
  expect(backend.state.renders).toHaveLength(2);
  expectModelerError(() => view.project([Number.NaN, 0, 0]), 'API-E004');
  view.dispose();
  expectModelerError(() => view.project([0, 0, 0]), 'API-E001');
});

it('[CAM-R046] casts normalized viewport rays', () => {
  const { view } = setup();
  const ray = view.screenRay(400, 200);
  expect(ray.origin).toEqual([0, 0, -6]);
  expect(ray.direction[2]).toBeCloseTo(1);
  expect(Math.hypot(...view.screenRay(-20, 20).direction)).toBeCloseTo(1, 8);
  view.setFov(90);
  expect(view.screenRay(400, 0).direction[1]).toBeCloseTo(Math.SQRT1_2, 5);
  expectModelerError(() => view.screenRay(Number.POSITIVE_INFINITY, 0), 'API-E004');
  expectModelerError(() => createModeler({ backend: fakeBackend() }).screenRay(0, 0), 'API-E004');
});
it('[CAM-R047] intersects forward planes', () => {
  const { view } = setup();
  expect(view.unprojectToPlane(400, 200, { normal: [0, 1, 0], offset: 0 })).toBeNull();
  expect(view.unprojectToPlane(400, 200, { normal: [0, 0, 1], offset: 7 })).toBeNull();
  expectModelerError(
    () => view.unprojectToPlane(400, 200, { normal: [0, 0, 0], offset: 0 }),
    'API-E004',
  );
  view.orbit(8, -5);
  view.pan(0.02, 0.05);
  const p = view.project([0.5, 0.4, 1]);
  if (!p) throw Error('Missing projection');
  const hit = view.unprojectToPlane(p.x, p.y, { normal: [0, 0, 2], offset: -2 });
  expect(hit?.[0]).toBeCloseTo(0.5, 4);
  expect(hit?.[1]).toBeCloseTo(0.4, 4);
  expect(hit?.[2]).toBeCloseTo(1, 4);
});

it('[API-R064] snapshots uniform declarations', () => {
  const backend = fakeBackend();
  const pos = [1, 2, 3];
  const view = createModeler({ backend, uniforms: { pos, active: true } });
  pos[0] = 10;
  view.setUniforms({ active: false });
  view.compile(TRIANGLE_SOURCE);
  const frame = backend.state.renders[0];
  expect(frame?.shaderInputs?.slice(0, 8)).toEqual(Float32Array.of(0, 0, 0, 0, 1, 2, 3, 0));
  for (const uniforms of [
    { 'x;': 1 },
    { bad__name: true },
    { p: [1] },
    { p: [1, Number.POSITIVE_INFINITY] },
    { p: 1e50 },
    { p: Array(2) },
    Object.fromEntries(Array.from({ length: 17 }, (_, i) => [`x${i}`, i])),
  ]) {
    expectModelerError(
      () => createModeler({ backend, uniforms: uniforms as ShaderUniforms }),
      'API-E004',
    );
  }
  expectModelerError(() => createModeler({ uniforms: { x: 1 } }), 'API-E004');
});

it('[API-R065] batches typed patches', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend, uniforms: { x: 1, y: [1, 2], z: true } });
  view.compile(live);
  view.setUniforms({});
  const position = [3, 4];
  view.batch(() => {
    view.setLiveParams({ X: 1 });
    view.setUniforms({ x: 0.1, y: position });
    position[1] = 100;
    view.setUniforms({ z: false });
  });
  for (const patch of [
    { x: 2, y: [4, 5, 6] },
    { x: true },
    { z: 0 },
    { missing: 3 },
    { y: [Number.NaN, 0] },
  ]) {
    expectModelerError(() => view.setUniforms(patch), 'API-E004');
  }
  expect(backend.state.renders).toHaveLength(2);
  expect(backend.state.uploads).toHaveLength(1);
  const latest = () => backend.state.renders.at(-1)?.shaderInputs;
  expect(latest()?.slice(0, 9)).toEqual(Float32Array.of(0.1, 0, 0, 0, 3, 4, 0, 0, 0));
  expect(backend.state.renders[0]?.shaderInputs?.[0]).toBe(1);
  expect(backend.state.renders[1]?.cameraPosition?.[0]).toBe(1);
  backend.setRenderError(Error('lost'));
  expect(() => view.setUniforms({ x: 5 })).toThrow('lost');
  backend.setRenderError(undefined);
  view.compile(live);
  expect(latest()?.[0]).toBe(5);
  view.dispose();
  expectModelerError(() => view.setUniforms({}), 'API-E001');
});

it('[RND-R235] emits typed accessors', () => {
  const schema = new Uniforms({ clock: 1, color: [1, 2, 3], night: false });
  expect(schema.shader('body', 'glsl')).toContain('vec3 app_color()');
  expect(schema.shader('body', 'wgsl')).toContain('fn app_clock()');
  expect(schema.shader('body', 'post')).toContain('fn app_night()');
  expect(new Uniforms({}).shader('body', 'glsl')).toBe('body');
});

it('[RND-R236] validates detached frame values', () => {
  const { backend } = setup();
  const frame = backend.state.renders[0];
  if (!frame) throw Error('Missing frame');
  const shaderInputs = new Float32Array(64);
  const copy = snapshotFrame({ ...frame, shaderInputs });
  shaderInputs[0] = Number.POSITIVE_INFINITY;
  expect(copy.shaderInputs?.[0]).toBe(0);
  for (const input of [shaderInputs, new Float32Array(63)])
    expect(() => snapshotFrame({ ...frame, shaderInputs: input })).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});

it('[CAM-R045] rejects a collapsed float32 projection', () => {
  const { view } = setup();
  view.resize(1e50, 1);
  expectModelerError(() => view.project([0, 0, 0]), 'API-E004');
});

it('[RND-R235] preserves existing post bindings without a schema', () => {
  const settings = {
    auxiliary: {},
    mirror: undefined,
    post: 'fn postState()->f32{return postTime;}',
  };
  const code = postWGSL(settings, false);
  expect(code).toContain('var<uniform> postTime:f32;');
  expect(code).not.toContain('ModelerPostState');
});
