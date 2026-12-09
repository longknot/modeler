import { expect, it } from 'vitest';
import { attributeBoneTable } from '../../../src/render/pathtracer/bone-table.js';
import { IDENTITY, bones, packScene, refit } from '../../../src/render/pathtracer/scene.js';
import { frame, geometryBuffers } from '../render/helpers.js';

it('[RND-R123] packs immutable attribute bits and high matrices into private aligned transport', () => {
  const attributes = new Uint32Array([0xffffffff, 7, 256, 1]);
  const original = attributes.slice();
  const palette = Array.from({ length: 257 }, () => IDENTITY.slice());
  const high = palette[256];
  if (!high) throw Error('missing high slot');
  high[12] = 5;
  const payload = attributeBoneTable(attributes, frame({ bones: palette }), 300);
  expect(payload.slice(0, 4)).toEqual(original);
  expect(new Float32Array(payload.buffer)[4 + 256 * 16 + 12]).toBe(5);
  high[12] = 9;
  attributes.fill(0);
  expect(payload.slice(0, 4)).toEqual(original);
  expect(new Float32Array(payload.buffer)[4 + 256 * 16 + 12]).toBe(5);
  expect(new Float32Array(payload.buffer).slice(4 + 257 * 16).every((v) => v === 0)).toBe(true);
});

it('[RND-R123] refits high-index geometry and gives omitted nonzero matrices zero bounds', () => {
  const g = geometryBuffers();
  g.bones.fill(256);
  const scene = packScene(g);
  const palette = Array.from({ length: 257 }, () => IDENTITY.slice());
  const high = palette[256];
  if (!high) throw Error('missing high slot');
  high[12] = 5;
  const indices = scene.bvh?.indices.slice();
  const result = new Float32Array(refit(scene, palette));
  expect(result[0]).toBeGreaterThan(4);
  const missing = new Float32Array(refit(scene, [IDENTITY]));
  expect(Math.abs(missing[0] ?? Number.NaN)).toBeLessThan(0.001);
  expect(Math.abs(missing[4] ?? Number.NaN)).toBeLessThan(0.001);
  expect(scene.bvh?.indices).toEqual(indices);
  expect(bones({ viewProjection: IDENTITY })[0]).toEqual(IDENTITY);
  expect(bones(frame({ bones: [] }))[0]).toEqual(IDENTITY);
  expect(bones(frame({ bones: [new Float32Array(16)] }))[0]).toEqual(new Float32Array(16));
});
