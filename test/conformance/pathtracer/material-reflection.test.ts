import { expect, it } from 'vitest';
import { packScene } from '../../../src/render/pathtracer/scene.js';
import { geometryBuffers } from '../render/helpers.js';
it('[RND-R055] packs material reflection coefficients into unused lanes without mutating source', () => {
  const material = {
    model: 'surface-v1' as const,
    baseColor: [0.8, 0.2, 0.1] as const,
    emission: [2, 3, 4] as const,
    reflectivity: 0.25,
    metallicity: 0.75,
    glossiness: 0.8,
    transmission: 0,
    ior: 1.5,
  };
  const g = { ...geometryBuffers(), materials: [material], materialIds: new Uint32Array([0]) };
  const before = structuredClone(g);
  expect(packScene(g).materials).toEqual(
    Float32Array.from([0.8, 0.2, 0.1, 0.25, 2, 3, 4, 0.75, 0.8, 0, 0, 0]),
  );
  expect(g).toEqual(before);
});
