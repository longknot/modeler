import { expect, it } from 'vitest';
import { tintColor } from '../../../src/render/color-tints.js';
import { buildNormalMaps } from '../../../src/render/pathtracer/normal-maps.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from './helpers.js';

it('[RND-R089] native H/L uses hue turns and signed HSL lightness with neutral identity', () => {
  const vectors: [number[], number, number, number[]][] = [
    [[1, 0, 0], 1 / 3, 0, [0, 1, 0]],
    [[1, 0, 0], -1 / 3, 0, [0, 0, 1]],
    [[0.2, 0.4, 0.6], 0, 0.5, [0.55, 0.7, 0.85]],
    [[0.2, 0.4, 0.6], 0, -0.5, [0.1, 0.2, 0.3]],
    [[0.4, 0.4, 0.4], 0.7, 0.5, [0.7, 0.7, 0.7]],
    [[0.2, 0.4, 0.6], 1, 0, [0.2, 0.4, 0.6]],
    [[0.2, 0.4, 0.6], 0.25, -2, [0, 0, 0]],
    [[0.2, 0.4, 0.6], 0.25, 2, [1, 1, 1]],
    [[2, -1, 0.4], 0, 0, [1, 0, 0.4]],
  ];
  for (const [rgb, h, l, expected] of vectors)
    tintColor(rgb, h, l).forEach((v, i) => expect(v).toBeCloseTo(expected[i] ?? 0, 6));
  expect(tintColor([0.2, 0.4, 0.6], 0, 0)).toEqual([0.2, 0.4, 0.6]);
});

it('[RND-R091] tint payload snapshots weights, reuses BVH and summaries use tinted centroid', () => {
  const g = geometryBuffers();
  g.positions.set([0, 0, 0, 1, 2, 0, 0, 1, 0, 1, 0, 1]);
  for (let i = 0; i < 3; i++) {
    g.colors.set([1, 0, 0, 0], i * 4);
    g.weights.set([20, -10, 1 / 3, 0], i * 4);
  }
  const before = structuredClone(g);
  const scene = packScene(g);
  expect(scene.shading.length).toBe(Math.max(36, scene.materials.length + 12));
  expect(Array.from(scene.tints.slice(0, 2))).toEqual([Math.fround(1 / 3), 0]);
  const maps = buildNormalMaps(scene, g, [IDENTITY], 8);
  expect(maps.clusters).toBe(1);
  const at = (maps.data[0] ?? 0) * 4;
  expect(maps.data[at + 4]).toBeCloseTo(0, 5);
  expect(maps.data[at + 5]).toBeCloseTo(1, 5);
  expect(maps.data[at + 6]).toBeCloseTo(0, 5);
  expect(g).toEqual(before);
  g.weights[2] = 0.5;
  expect(scene.tints[0]).toBe(Math.fround(1 / 3));
  const next = packScene(g, scene);
  expect(next.bvh).toBe(scene.bvh);
  expect(next.shading).not.toEqual(scene.shading);
});

it('[RND-R089] near-black and near-white tints remain finite and retain saturation', () => {
  const dark = tintColor([1e-9, 2e-9, 3e-9], 1 / 3, 0.5);
  dark.forEach((v, i) => expect(v).toBeCloseTo([0.75, 0.25, 0.5][i] ?? 0, 7));
  for (const rgb of [
    [1e-310, 2e-310, 3e-310],
    [1, 1, Math.fround(0.99999994)],
    [0, 0, 0],
    [1, 1, 1],
  ])
    expect(tintColor(rgb, 1 / 3, -0.5).every(Number.isFinite)).toBe(true);
});
