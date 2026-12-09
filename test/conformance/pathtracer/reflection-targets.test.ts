import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateTracerOptions } from '../../../src/render/pathtracer/backend.js';
import { buildReflectionTargets } from '../../../src/render/pathtracer/reflection-targets.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';
const material = {
  model: 'surface-v1' as const,
  baseColor: [0.8, 0.3, 0.1] as const,
  reflectivity: 1,
  metallicity: 0,
  transmission: 0,
  glossiness: 1,
  ior: 1.5,
  emission: [0, 0, 0] as const,
};
function source() {
  const g = geometryBuffers(9);
  g.positions.set([
    0, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1, 0, 0, 3, 1, 2, 0, 3, 1, 0, 1, 3, 1, 2, 0, 0, 1, 2, 1, 0, 1,
    0, 1, 0, 1,
  ]);
  return { ...g, materials: [material], materialIds: new Uint32Array(3) };
}
it('[RND-R065] validates independent reflection settings and budget0 defaults', () => {
  expect(validateTracerOptions().reflectionSampling).toEqual({
    mode: 'ordinary',
    candidates: 0,
    suppressUntargeted: false,
    suppressChains: false,
  });
  expect(
    validateTracerOptions({ reflectionSampling: { mode: 'targeted-replacement' } })
      .reflectionSampling.candidates,
  ).toBe(1);
  for (const reflectionSampling of [
    {},
    { mode: 'bad' },
    { mode: 'ordinary', candidates: 1 },
    { mode: 'targeted-replacement', candidates: 3 },
    { mode: 'targeted-replacement', suppressChains: 1 },
    { mode: 'targeted-replacement', suppressUntargeted: null },
    { mode: 'targeted-replacement', unknown: 1 },
    [],
    null,
  ])
    expect(() => validateTracerOptions({ reflectionSampling } as never)).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});
it('[RND-R066] groups noncontiguous coplanar surfaces with exact lookup and immutable deterministic data', () => {
  const g = source();
  const before = structuredClone(g);
  const scene = packScene(g);
  const c = buildReflectionTargets(scene, g, [IDENTITY]);
  expect(c.targets).toBe(2);
  expect(c.planes).toBe(2);
  const at = (c.data[1] ?? 0) * 4;
  expect(c.data[at]).toBe(c.data[at + 2]);
  expect(c.data[at]).not.toBe(c.data[at + 1]);
  expect(c.data[at]).toBeGreaterThan(0);
  expect(buildReflectionTargets(scene, g, [IDENTITY]).data).toEqual(c.data);
  expect(g).toEqual(before);
  const m = IDENTITY.slice();
  m[14] = 2;
  expect(buildReflectionTargets(scene, g, [m]).data[6]).toBe(2);
  const legacy = {
    positions: g.positions,
    normals: g.normals,
    colors: g.colors,
    weights: g.weights,
    bones: g.bones,
  };
  expect(buildReflectionTargets(packScene(legacy), legacy, [IDENTITY]).targets).toBe(0);
  const zero = new Float32Array(16);
  expect(buildReflectionTargets(scene, g, [zero]).targets).toBe(0);
});
it('[RND-R066] ranks and limits target catalog while respecting BALL identity/material eligibility', () => {
  const g = geometryBuffers(65 * 3);
  for (let t = 0; t < 65; t++) g.positions.set([0, 0, t, 1, t + 1, 0, t, 1, 0, 1, t, 1], t * 12);
  const input = { ...g, materials: [material], materialIds: new Uint32Array(65) };
  const c = buildReflectionTargets(packScene(input), input, [IDENTITY]);
  expect(c.targets).toBe(64);
  const at = (c.data[1] ?? 0) * 4;
  expect(c.data[at]).toBe(0);
  expect(c.data[at + 64]).toBe(1);
  expect(() =>
    buildReflectionTargets(
      { ...packScene(source()), packed: { length: 36 * 17000000 } as Float32Array },
      source(),
      [IDENTITY],
    ),
  ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
});

it('[RND-R066] registers native BALL radius and preserves identity-bone constraints', () => {
  const ball = buildGeometry({
    irVersion: 1,
    commands: [
      {
        kind: 'ball',
        frame: {
          position: [1, 2, 3],
          orientation: [0, 0, 0, 1],
          scale: 2,
          color: [1, 1, 1, 0],
          weight: [0, 0, 0, 0],
          material: { reflectivity: 1, glossiness: 1 },
        },
      },
    ],
  });
  if (!ball.ok) throw Error('BALL fixture failed');
  const scene = packScene(ball.buffers);
  const cache = buildReflectionTargets(scene, ball.buffers, [IDENTITY]);
  expect(cache.balls).toBe(1);
  expect(cache.planes).toBe(0);
  expect(Array.from(cache.data.slice(4, 9))).toEqual([1, 2, 3, 1, 2]);
  const moved = IDENTITY.slice();
  moved[12] = 1;
  expect(() => buildReflectionTargets(scene, ball.buffers, [moved])).toThrow(
    expect.objectContaining({ code: 'RND-E006' }),
  );
});

it('[RND-R066] cancellation padding never merges distinct small posed planes', () => {
  const g = geometryBuffers(6);
  const points = [999999, 999999, 0, 1, 999999.0625, 999999.0625, 0, 1, 999999, 999999, 1, 1];
  g.positions.set([...points, ...points]);
  g.bones.fill(1, 3);
  const input = { ...g, materials: [material], materialIds: new Uint32Array(2) };
  const m = new Float32Array(16);
  m[0] = 1e6;
  m[4] = -1e6;
  m[9] = 1;
  m[2] = 1;
  m[12] = 1;
  m[14] = -999999;
  m[15] = 1;
  const second = m.slice();
  second[12] = 2;
  const cache = buildReflectionTargets(packScene(input), input, [m, second]);
  expect(cache.targets).toBe(2);
});
