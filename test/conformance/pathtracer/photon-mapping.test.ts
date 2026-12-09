import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateTracerOptions } from '../../../src/render/pathtracer/backend.js';
import {
  buildPhotonIndex,
  buildPhotonTargets,
  flatPhotonGather,
  indexedPhotonGather,
} from '../../../src/render/pathtracer/photon-data.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';
it('[RND-R069] validates photon settings and snapshots defaults before acquisition', () => {
  expect(validateTracerOptions().photonMapping.mode).toBe('off');
  const input = { mode: 'caustics' as const, photons: 128 };
  const value = validateTracerOptions({ photonMapping: input });
  input.photons = 1;
  expect(value.photonMapping).toEqual({
    mode: 'caustics',
    photons: 128,
    radius: 0.2,
    maxReflections: 4,
  });
  for (const photonMapping of [
    null,
    [],
    {},
    { mode: 'off', photons: 1 },
    { mode: 'caustics', photons: 0 },
    { mode: 'caustics', photons: 262145 },
    { mode: 'caustics', radius: Number.NaN },
    { mode: 'caustics', radius: 0 },
    { mode: 'caustics', maxReflections: 5 },
    { mode: 'caustics', extra: 0 },
  ]) {
    expect(() => validateTracerOptions({ photonMapping } as never)).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
  }
  expect(() =>
    validateTracerOptions({
      photonMapping: { mode: 'caustics' },
      reflectionSampling: { mode: 'targeted-replacement' },
    }),
  ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
});
const pure = {
  model: 'surface-v1' as const,
  baseColor: [0.8, 0.4, 0.2] as const,
  reflectivity: 1,
  metallicity: 0,
  transmission: 0,
  glossiness: 1,
  ior: 1.5,
  emission: [0, 0, 0] as const,
};
it('[RND-R070] builds deterministic posed area targets without 64-target truncation', () => {
  const g = geometryBuffers(65 * 3);
  for (let t = 0; t < 65; t++) g.positions.set([0, 0, t, 1, t + 1, 0, t, 1, 0, 1, t, 1], t * 12);
  const input = { ...g, materials: [pure], materialIds: new Uint32Array(65) };
  const scene = packScene(input);
  const a = buildPhotonTargets(scene, input, [IDENTITY], 0.2, 1024);
  expect(a.count).toBe(65);
  expect(a.data).toEqual(buildPhotonTargets(scene, input, [IDENTITY], 0.2, 1024).data);
  expect(a.lookup.every((v) => v === 1)).toBe(true);
  const moved = IDENTITY.slice();
  moved[12] = 2;
  expect(buildPhotonTargets(scene, input, [moved], 0.2, 1024).data[8]).toBe(2);
  expect(
    buildPhotonTargets(
      scene,
      { ...input, materials: [{ ...pure, reflectivity: 0.5 }] },
      [IDENTITY],
      0.2,
      1024,
    ).count,
  ).toBe(0);
  expect(() =>
    buildPhotonTargets(scene, input, [moved.map((v, i) => (i === 12 ? 1000 : v))], 0.0001, 1024),
  ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
});
it('[RND-R071] indexed cone gather matches an independent flat oracle for cells, depths, planes and black flux', () => {
  const raw = new Float32Array(12 * 64);
  for (let i = 0; i < 64; i++)
    raw.set(
      [
        ((i % 8) - 4) * 0.04,
        0,
        (Math.floor(i / 8) - 4) * 0.04,
        1 + (i % 4),
        0,
        1,
        0,
        0,
        i % 3 === 0 ? 0 : 1,
        0.5,
        0.25,
        0,
      ],
      i * 12,
    );
  const cache = buildPhotonIndex(raw, 0.2, new Float32Array([1, 0, 1]), 4);
  expect(cache.data).toEqual(buildPhotonIndex(raw, 0.2, new Float32Array([1, 0, 1]), 4).data);
  for (const position of [
    [0, 0, 0],
    [-0.2, 0, -0.2],
    [0.19999999, 0, -0.0000001],
    [0.4, 0, 0.4],
  ])
    for (const depth of [0, 1, 2, 4]) {
      const a = indexedPhotonGather(cache, position, [0, 1, 0], depth);
      const b = flatPhotonGather(raw, position, [0, 1, 0], 0.2, depth);
      a.forEach((v, i) => expect(v).toBeCloseTo(b[i] ?? 0, 5));
    }
  expect(indexedPhotonGather(cache, [0, 0.1, 0], [0, 1, 0], 4)).toEqual([0, 0, 0]);
  expect(indexedPhotonGather(cache, [0, 0, 0], [0, -1, 0], 4)).toEqual([0, 0, 0]);
  const bad = raw.slice();
  bad[8] = Number.POSITIVE_INFINITY;
  expect(() => buildPhotonIndex(bad, 0.2, new Float32Array(3), 4)).toThrow(
    expect.objectContaining({ code: 'RND-E008' }),
  );
});

it('[RND-R071] cone amplitude, depth and quantized boundary gathering follow an independent geometric oracle', () => {
  const radius = 0.2;
  const raw = Float32Array.from([
    0, 0, 0, 1, 0, 1, 0, 0, 2, 3, 4, 0, 0.1, 0, 0, 2, 0, 1, 0, 0, 5, 0, 0, 0,
  ]);
  const cache = buildPhotonIndex(raw, radius, new Float32Array(0), 4);
  const at = indexedPhotonGather(cache, [0, 0, 0], [0, 1, 0], 1);
  at.forEach((v, k) =>
    expect(v).toBeCloseTo((([2, 3, 4][k] ?? 0) * 3) / (Math.PI * radius * radius), 4),
  );
  expect(indexedPhotonGather(cache, [0, 0, 0], [0, 1, 0], 2)[0]).toBeGreaterThan(at[0] ?? 0);
  // At a large cell index the2R cell width must keep every geometric neighbor reachable.
  const boundary = new Float32Array(24);
  boundary.set([100000, 0, 0, 1, 0, 1, 0, 0, 1, 0, 0, 0]);
  boundary.set([100000.18, 0, 0, 1, 0, 1, 0, 0, 2, 0, 0, 0], 12);
  const indexed = buildPhotonIndex(boundary, radius, new Float32Array(0), 4);
  const p = [100000.09, 0, 0];
  let expected = 0;
  for (let i = 0; i < 2; i++) {
    const distance = Math.abs((boundary[i * 12] ?? 0) - (p[0] ?? 0));
    if (distance < radius)
      expected +=
        ((boundary[i * 12 + 8] ?? 0) * (1 - distance / radius) * 3) / (Math.PI * radius * radius);
  }
  expect(indexedPhotonGather(indexed, p, [0, 1, 0], 4)[0]).toBeCloseTo(expected, 5);
});

it('[RND-R070] tiny and transmissive mirrors are absent from both launch and replacement membership', () => {
  const g = geometryBuffers(6);
  g.positions.set([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1]);
  const input = {
    ...g,
    materials: [pure, { ...pure, transmission: 1 }],
    materialIds: Uint32Array.from([0, 1]),
  };
  const c = buildPhotonTargets(packScene(input), input, [IDENTITY], 0.2, 1);
  expect(c.count).toBe(1);
  expect(Array.from(c.lookup)).toEqual([1, 0]);
  const base = (1 + 4 * c.count) * 4;
  expect(Array.from(c.data.slice(base, base + 2))).toEqual([1, 0]);
});

it('[RND-R070] excludes tiny BALLs and rejects unrepresentable area CDF mass', () => {
  const ball = buildGeometry({
    irVersion: 1,
    commands: [
      {
        kind: 'ball',
        frame: {
          position: [0, 0, 0],
          orientation: [0, 0, 0, 1],
          scale: 0.00005,
          color: [1, 1, 1, 0],
          weight: [0, 0, 0, 0],
          material: { reflectivity: 1 },
        },
      },
    ],
  });
  if (!ball.ok) throw Error('Tiny BALL fixture failed');
  const c = buildPhotonTargets(packScene(ball.buffers), ball.buffers, [IDENTITY], 0.2, 1);
  expect(c.count).toBe(0);
  expect(c.lookup[0]).toBe(0);
  const g = geometryBuffers(6);
  g.positions.set([0, 0, 0, 1, 1e6, 0, 0, 1, 0, 1e6, 0, 1, 0, 0, 1, 1, 1, 0, 1, 1, 0, 1, 1, 1]);
  const input = { ...g, materials: [pure], materialIds: new Uint32Array(2) };
  expect(() => buildPhotonTargets(packScene(input), input, [IDENTITY], 1, 1)).toThrow(
    expect.objectContaining({ code: 'RND-E008' }),
  );
});

it('[RND-R070] reflectivity1 with fractional metallicity remains outside pure-mirror replacement', () => {
  const g = geometryBuffers(3);
  g.positions.set([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]);
  const input = {
    ...g,
    materials: [{ ...pure, reflectivity: 1, metallicity: 0.5 }],
    materialIds: new Uint32Array(1),
  };
  const c = buildPhotonTargets(packScene(input), input, [IDENTITY], 0.2, 1);
  expect(c.count).toBe(0);
  expect(c.lookup[0]).toBe(0);
});
