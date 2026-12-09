import type { Vec3 } from '../../src/ir/index.js';
import { cross, dot, subtract } from '../../src/math/vectors.js';
export interface PlanarMirror {
  p: Vec3;
  n: Vec3;
  first: number;
  last: number;
  color: Vec3;
}
export function validatePlanarSamples(value: unknown): asserts value is number {
  if (typeof value !== 'number' || ![4, 16, 64].includes(value))
    throw Error('Planar light budget must be4/16/64');
}
/** Only contiguous coplanar triangles of equal material share a finite-mirror range. */
export function planarMirrors(packed: Float32Array, firstTriangle = 0): PlanarMirror[] {
  if (!Number.isInteger(firstTriangle) || firstTriangle < 0 || firstTriangle > packed.length / 36)
    throw Error('Planar mirror triangle range is out of bounds');
  const mirrors: PlanarMirror[] = [];
  const vector = (at: number): Vec3 => [packed[at] ?? 0, packed[at + 1] ?? 0, packed[at + 2] ?? 0];
  for (let i = firstTriangle; i < packed.length / 36; i++) {
    const at = i * 36;
    if (packed[at + 7] !== 1) continue;
    const a = vector(at);
    const g = cross(subtract(vector(at + 12), a), subtract(vector(at + 24), a));
    const size = Math.hypot(...g);
    if (!(size > 2e-15) || !Number.isFinite(size)) continue;
    const n: Vec3 = [g[0] / size, g[1] / size, g[2] / size];
    let group = mirrors.find(
      (m) =>
        m.last === i - 1 &&
        Math.abs(dot(m.n, n)) > 0.99999 &&
        [a, vector(at + 12), vector(at + 24)].every(
          (p) => Math.abs(dot(subtract(p, m.p), m.n)) < 1e-5,
        ) &&
        m.color.every((v, j) => Math.abs(v - (packed[at + 8 + j] ?? 0)) < 1e-6),
    );
    if (!group) {
      group = { p: a, n, first: i, last: i, color: vector(at + 8) };
      mirrors.push(group);
    }
    group.last = i;
  }
  if (mirrors.length > 32) throw Error('Experiment supports at most32 planar mirror groups');
  return mirrors;
}
