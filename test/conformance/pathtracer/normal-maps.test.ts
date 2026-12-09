import { expect, it } from 'vitest';
import { validateTracerOptions } from '../../../src/render/pathtracer/backend.js';
import { buildNormalMaps, normalBin } from '../../../src/render/pathtracer/normal-maps.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';
function patch() {
  const g = geometryBuffers();
  g.positions.set([0, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1]);
  g.colors.set([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
  return g;
}
it('[RND-R060] validates opt-in maps and isolation without changing stochastic defaults', () => {
  expect(validateTracerOptions().indirectLighting).toEqual({ mode: 'stochastic', isolate: false });
  expect(
    validateTracerOptions({ indirectLighting: { mode: 'bvh-normal-maps' } }).indirectLighting,
  ).toEqual({ mode: 'bvh-normal-maps', resolution: 8, isolate: false });
  for (const indirectLighting of [
    {},
    { mode: 'bad' },
    { mode: 'stochastic', resolution: 4 },
    { mode: 'bvh-normal-maps', resolution: 6 },
    { mode: 'stochastic', isolate: 1 },
    { mode: 'stochastic', unknown: 1 },
    [],
    null,
  ])
    expect(() => validateTracerOptions({ indirectLighting } as never)).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});
it('[RND-R061] conserves opposite side area/color and dark bins deterministically', () => {
  const g = patch();
  for (const grid of [4, 8] as const) {
    const scene = packScene(g);
    const cache = buildNormalMaps(scene, g, [IDENTITY], grid);
    expect(cache.clusters).toBe(1);
    expect(cache.occupiedBins).toBe(2);
    expect(cache.data.byteLength).toBe(80);
    const start = cache.data[0] ?? 0;
    expect(cache.data[1]).toBe(2);
    expect(Array.from(cache.data.slice(start * 4, start * 4 + 16))).toEqual([
      0, 0, 1, 1, 1, 0, 0, 0, 0, 0, -1, 1, 1, 0, 0, 0,
    ]);
    expect(buildNormalMaps(scene, g, [IDENTITY], grid).data).toEqual(cache.data);
    expect(normalBin([0, 0, 1], grid)).not.toBe(normalBin([0, 0, -1], grid));
  }
  g.colors.fill(0);
  const dark = buildNormalMaps(packScene(g), g, [IDENTITY], 8);
  expect(dark.occupiedBins).toBe(2);
  expect(dark.data[7]).toBe(1);
  expect(dark.data[8]).toBe(0);
});
it('[RND-R061] [RND-R063] recomputes posed areas and excludes reflective/emissive/degenerate sources', () => {
  const g = patch();
  const m = IDENTITY.slice();
  m[0] = 2;
  expect(buildNormalMaps(packScene(g), g, [m], 8).data[7]).toBe(2);
  const material = {
    model: 'surface-v1' as const,
    baseColor: [1, 1, 1] as const,
    reflectivity: 0.04,
    metallicity: 0,
    transmission: 0,
    glossiness: 1,
    ior: 1.5,
    emission: [0, 0, 0] as const,
  };
  const reflective = { ...g, materials: [material], materialIds: new Uint32Array([0]) };
  expect(buildNormalMaps(packScene(reflective), reflective, [IDENTITY], 8).clusters).toBe(0);
  const diffuse = { ...reflective, materials: [{ ...material, reflectivity: 0 }] };
  expect(buildNormalMaps(packScene(diffuse), diffuse, [IDENTITY], 8).clusters).toBe(1);
  const zero = new Float32Array(16);
  expect(buildNormalMaps(packScene(g), g, [zero], 8).clusters).toBe(0);
  expect(() =>
    buildNormalMaps(
      { ...packScene(g), packed: { length: 36 * 900000 } as Float32Array },
      g,
      [IDENTITY],
      8,
    ),
  ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
});

it('[RND-R061] preserves unequal-area color mass under subdivision and keeps a bounded disjoint frontier', () => {
  const make = (split: boolean) => {
    const g = geometryBuffers(split ? 9 : 6);
    const red = split
      ? [0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1]
      : [0, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1];
    g.positions.set([...red, 3, 0, 0, 1, 7, 0, 0, 1, 3, 1.5, 0, 1]);
    g.colors.fill(0);
    for (let v = 0; v < g.bones.length; v++) g.colors[v * 4 + (v < red.length / 4 ? 0 : 2)] = 1;
    return g;
  };
  const aggregate = (g: ReturnType<typeof make>) => {
    const c = buildNormalMaps(packScene(g), g, [IDENTITY], 8);
    const at = (c.data[0] ?? 0) * 4;
    return Array.from(c.data.slice(at + 3, at + 7));
  };
  expect(aggregate(make(false))).toEqual([4, 1, 0, 3]);
  expect(aggregate(make(true))).toEqual([4, 1, 0, 3]);
  const many = geometryBuffers(65 * 3);
  for (let t = 0; t < 65; t++)
    many.positions.set([t * 3, 0, 0, 1, t * 3 + 2, 0, 0, 1, t * 3, 1, 0, 1], t * 12);
  const c = buildNormalMaps(packScene(many), many, [IDENTITY], 4);
  expect(c.clusters).toBeGreaterThan(1);
  const starts = new Map<number, number>();
  for (let t = 0; t < 65; t++) {
    expect(c.data[t * 4 + 1]).toBeGreaterThan(0);
    const first = c.data[t * 4] ?? 0;
    starts.set(first, (starts.get(first) ?? 0) + 1);
  }
  expect([...starts.values()].every((n) => n <= 64)).toBe(true);
  expect(starts.size).toBe(c.clusters);
});
it('[RND-R061] leaves unsupported mixed leaves unmapped and excludes emissive sources', () => {
  const g = geometryBuffers(6);
  g.positions.set([0, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1, 3, 0, 0, 1, 5, 0, 0, 1, 3, 1, 0, 1]);
  const material = {
    model: 'surface-v1' as const,
    baseColor: [1, 1, 1] as const,
    reflectivity: 0,
    metallicity: 0,
    transmission: 0,
    glossiness: 1,
    ior: 1.5,
    emission: [1, 0, 0] as const,
  };
  const mixed = { ...g, materials: [material], materialIds: Uint32Array.from([0xffffffff, 0]) };
  const c = buildNormalMaps(packScene(mixed), mixed, [IDENTITY], 8);
  expect(c.clusters).toBe(0);
  expect(c.data.slice(0, 8)).toEqual(new Float32Array(8));
});
