import { expect, it } from 'vitest';
import { buildNormalMaps } from '../../../src/render/pathtracer/normal-maps.js';
import { buildPhotonTargets } from '../../../src/render/pathtracer/photon-data.js';
import { buildReflectionTargets } from '../../../src/render/pathtracer/reflection-targets.js';
import { IDENTITY, packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';

it('[RND-R082] [RND-R084] [RND-R085] packs glossiness and excludes rough ideal-cache targets', () => {
  const g = {
    ...geometryBuffers(),
    materials: [
      {
        model: 'surface-v1' as const,
        baseColor: [0.8, 0.3, 0.1] as const,
        emission: [0, 0, 0] as const,
        reflectivity: 1,
        metallicity: 0,
        transmission: 0,
        glossiness: 0.4,
        ior: 1.5,
      },
    ],
    materialIds: new Uint32Array([0]),
  };
  g.positions.set([0, 0, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1]);
  const scene = packScene(g);
  expect(scene.materials[8]).toBeCloseTo(0.4);
  expect(buildPhotonTargets(scene, g, [IDENTITY], 0.2, 128).count).toBe(0);
  expect(buildReflectionTargets(scene, g, [IDENTITY]).targets).toBe(0);
  const matte = { ...g, materials: g.materials.map((m) => ({ ...m, reflectivity: 0 })) };
  expect(buildNormalMaps(packScene(matte), matte, [IDENTITY], 8).clusters).toBe(0);
  const cached = { ...matte, materials: matte.materials.map((m) => ({ ...m, glossiness: 1 })) };
  expect(buildNormalMaps(packScene(cached), cached, [IDENTITY], 8).clusters).toBe(1);
  const sharp = { ...g, materials: g.materials.map((m) => ({ ...m, glossiness: 1 })) };
  expect(buildPhotonTargets(packScene(sharp), sharp, [IDENTITY], 0.2, 128).count).toBe(1);
  expect(buildReflectionTargets(packScene(sharp), sharp, [IDENTITY]).targets).toBe(1);
});
