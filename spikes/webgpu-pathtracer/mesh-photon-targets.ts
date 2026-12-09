import { planarPhotonTarget } from './planar-photon-target.js';
export const MESH_TARGET_LIMIT = 1_000_000;
export const MESH_PHOTON_CHUNK = 1024;
export interface MeshPhotonTargets {
  readonly data: Float32Array<ArrayBuffer>;
  readonly count: number;
  readonly sphereTargets: number;
  readonly planarTargets: number;
}
/** Stable typed tables and float64 prefix sums; each stored interval defines its actual PDF. */
export async function buildMeshPhotonTargets(
  packed: Float32Array,
  light: readonly number[],
  radius: number,
  current: () => boolean = () => true,
): Promise<MeshPhotonTargets | null> {
  if (!current()) return null;
  const length = Math.min(packed.length / 36, MESH_TARGET_LIMIT);
  const indices = new Uint32Array(length);
  const weights = new Float64Array(length);
  let count = 0;
  let total = 0;
  let sphereTargets = 0;
  let planarTargets = 0;
  for (let start = 0; start < packed.length; start += 8192 * 36) {
    if (!current()) return null;
    for (let at = start; at < Math.min(start + 8192 * 36, packed.length); at += 36) {
      const tag = packed[at + 7];
      let weight: number | null = null;
      if (tag === 1) weight = planarPhotonTarget(packed, at, light, radius);
      else if (tag === 3) {
        const d = Math.hypot(
          (packed[at] ?? 0) - (light[0] ?? 0),
          (packed[at + 1] ?? 0) - (light[1] ?? 0),
          (packed[at + 2] ?? 0) - (light[2] ?? 0),
        );
        const r = packed[at + 3] ?? 0;
        if (d <= r + radius + 0.0001) throw Error('Photon emitter must not overlap a mirror BALL');
        weight = (r * r) / (d * d);
      }
      if (weight === null) continue;
      if (!Number.isFinite(weight) || weight < 0) throw Error('Invalid mesh photon target weight');
      if (count === MESH_TARGET_LIMIT) throw Error('Mesh photon target limit1000000 exceeded');
      indices[count] = at / 36;
      weights[count] = weight;
      total += weight;
      count++;
      if (tag === 3) sphereTargets++;
      else planarTargets++;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  if (!current()) return null;
  const data = new Float32Array(count * 4);
  let cumulative = 0;
  let previous = 0;
  for (let start = 0; start < count; start += 8192) {
    if (!current()) return null;
    for (let i = start; i < Math.min(start + 8192, count); i++) {
      cumulative += total > 0 ? (0.9 * (weights[i] ?? 0)) / total + 0.1 / count : 1 / count;
      const cdf = i === count - 1 ? 1 : Math.fround(cumulative);
      const probability = Math.fround(cdf - previous);
      if (!(probability > 0) || !Number.isFinite(probability))
        throw Error('Mesh photon CDF lost a target interval');
      data.set([indices[i] ?? 0, probability, cdf, 0], i * 4);
      previous = cdf;
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return current() ? { data, count, sphereTargets, planarTargets } : null;
}
