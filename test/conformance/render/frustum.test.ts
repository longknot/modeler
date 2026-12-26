import { expect, it } from 'vitest';
import { rasterEffects, reflectedFrame } from '../../../src/render/effects.js';
import { visibility } from '../../../src/render/frustum.js';
import { createWebGL2Backend } from '../../../src/render/index.js';
import { DEFAULT_SHADERS } from '../../../src/render/shaders.js';
import { pcssDraws } from '../../../src/render/shadows.js';
import { TRI, geometry, source } from '../materials/helpers.js';
import { fakeCanvas, frame, geometryBuffers, identity } from './helpers.js';

const block = 256 * 3;
function mesh(...xs: number[]) {
  const g = geometryBuffers(block * xs.length);
  xs.forEach((x, i) => {
    for (let j = i * block; j < (i + 1) * block; j++) g.positions[j * 4] = x;
  });
  return g;
}
function translated(x: number) {
  const m = identity();
  m[12] = x;
  return m;
}
function plan(g: ReturnType<typeof mesh>) {
  return visibility(g, [{ first: 0, count: g.bones.length }]);
}

it('[RND-R219] retains accepted bounds through rejection, movement and restore and replaces them on upload', () => {
  const canvas = fakeCanvas();
  const gl = canvas.gl;
  const backend = createWebGL2Backend(canvas.asCanvas());
  const g = mesh(0, 4);
  backend.upload(g);
  const uploads = gl.callsNamed('bufferData').length;
  g.positions.fill(0);
  expect(() => backend.upload(g)).toThrow();
  backend.render(frame());
  backend.render(frame({ viewProjection: translated(-4) }));
  expect(gl.callsNamed('bufferData')).toHaveLength(uploads);
  canvas.dispatch('webglcontextlost');
  canvas.dispatch('webglcontextrestored');
  backend.render(frame());
  backend.upload(mesh(4, 4));
  backend.render(frame());
  expect(gl.draws.map((d) => [d.first, d.count])).toEqual([
    [0, block],
    [block, block],
    [0, block],
  ]);
  backend.dispose();
});

it('[RND-R220] rejects outside each clip plane and retains touching, straddling and uncertain bounds', () => {
  const g = mesh(0);
  for (const axis of [0, 1, 2])
    for (const sign of [-1, 1]) {
      const m = identity();
      m[12 + axis] = 4 * sign;
      const query = plan(g);
      expect(query(m, [identity()])).toHaveLength(0);
      m[12 + axis] = sign * 1.0000001;
      expect(query(m, [identity()])).toHaveLength(1);
      m[12 + axis] = sign;
      expect(query(m, [identity()])).toHaveLength(1);
    }
  const spanning = mesh(4);
  spanning.positions[0] = -4;
  expect(plan(spanning)(identity(), [identity()])).toHaveLength(1);
  const distant = mesh(4);
  expect(plan(distant)(identity(), [])).toHaveLength(1);
  expect(plan(distant)(identity(), [translated(3e38)])).toHaveLength(1);
  distant.bones[0] = 1;
  expect(plan(distant)(identity(), [identity(), identity()])).toHaveLength(1);
  expect(plan(geometryBuffers(3))(translated(4), [identity()])).toHaveLength(1);
  expect(plan(geometryBuffers(block + 1))(translated(4), [identity()])).toHaveLength(1);
});

it('[RND-R220] follows separate bone poses without rescanning the original data', () => {
  const g = mesh(4, 4);
  g.bones.fill(1, block);
  const query = plan(g);
  g.positions.fill(0);
  expect(query(identity(), [identity(), translated(-4)])).toEqual([{ first: block, count: block }]);
  expect(query(identity(), [translated(-4), identity()])).toEqual([{ first: 0, count: block }]);
});

it('[RND-R221] preserves run bindings, offsets, adjacency and the 32 additional draw budget', () => {
  const runs = [
    { first: 0, count: block * 3, texture: 'A' },
    { first: block * 3, count: block, texture: 'B' },
  ];
  const query = visibility(mesh(4, 0, 0, 0), runs);
  expect(query(identity(), [identity()])).toEqual([
    { first: block, count: 2 * block, texture: 'A' },
    runs[1],
  ]);
  expect(query(translated(-4), [identity()])).toEqual([{ first: 0, count: block, texture: 'A' }]);
  for (const n of [33, 34]) {
    const alternating = mesh(...Array.from({ length: 2 * n }, (_, i) => (i % 2) * 4));
    const result = plan(alternating)(identity(), [identity()]);
    expect(result.length).toBe(n === 33 ? 33 : 1);
    expect(result[0]?.count).toBe(n === 33 ? block : block * 2 * n);
  }
});

it('[RND-R222] keeps mirror visibility independent from the camera and shadow caster ranges', () => {
  const g = mesh(4);
  const query = plan(g);
  const mirror = rasterEffects({ planarReflection: { plane: [1, 0, 0, -2] } })?.mirror;
  if (!mirror) throw Error('missing mirror');
  const f = frame();
  expect(query(f.viewProjection, f.bones)).toHaveLength(0);
  const reflected = reflectedFrame(f, mirror);
  expect(query(reflected.viewProjection, reflected.bones)).toHaveLength(1);
  expect(query(f.viewProjection, f.bones)).toHaveLength(0);
  expect(
    pcssDraws([g], frame({ lights: [{ position: [0, 0, 0], color: [1, 1, 1] }] })).flat(),
  ).toContainEqual({ part: 0, first: 0, count: block });
});

it('[RND-R222] bypasses culling on custom WebGL2 vertex programs including parts', () => {
  const canvas = fakeCanvas();
  const b = createWebGL2Backend(canvas.asCanvas(), {
    shaders: DEFAULT_SHADERS,
  });
  b.upload(mesh(4));
  b.render(frame());
  b.uploadParts?.([mesh(4), mesh(4)]);
  b.render(frame());
  expect(canvas.gl.draws.map((d) => d.count)).toEqual([block, block, block]);
  b.dispose();
});

it('[RND-R221] keeps distant subtrees culled when fragmented foreground needs a coarser level', () => {
  const g = mesh(...Array.from({ length: 128 }, (_, i) => (i >= 72 || i % 2 ? 4 : 0)));
  const result = plan(g)(identity(), [identity()]);
  expect(result).toEqual([{ first: 0, count: block * 72 }]);
});

it('[RND-R219] [RND-R221] preserves spatial locality of nested MDG invocations and falls back for interleaved branches', () => {
  const rules = `
 rule LEAF { ${TRI} }
 rule SPRIG { 16 * {y .001} LEAF {} }
 rule BOUGH { 16 * {x .001} SPRIG {} }
 rule PAIR { SPRIG {} SPRIG {x 4} }
 `;
  const grouped = geometry(source('BOUGH {} BOUGH {x 4}', rules));
  const interleaved = geometry(source('16 * {x .001} PAIR {}', rules));
  expect(grouped.bones.length).toBe(2 * block);
  expect(interleaved.bones.length).toBe(grouped.bones.length);
  const canvas = fakeCanvas();
  const backend = createWebGL2Backend(canvas.asCanvas(), { materialPreview: true });
  backend.uploadParts?.([grouped, interleaved]);
  backend.render(frame());
  expect(canvas.gl.draws.map((d) => [d.first, d.count])).toEqual([
    [0, block],
    [0, 2 * block],
  ]);
  backend.dispose();
});
