import type { GeometryBuffers } from '../../geometry/types.js';
import { tintColor } from '../color-tints.js';
import { RenderError } from '../types.js';
import { type Scene, triangleGeometry } from './scene.js';
export interface NormalMapCache {
  data: Float32Array;
  clusters: number;
  occupiedBins: number;
  preparationMs: number;
}
/** Same antipodal rotated-octahedron addressing as the spike. */
export function normalBin(n: readonly number[], size: 4 | 8): number {
  const [x = 0, y = 0, z = 0] = n;
  const d = Math.abs(x) + Math.abs(y) + Math.abs(z);
  const sign = Math.sign(z || x || y);
  const s = (sign * (x + y)) / d;
  const t = (sign * (x - y)) / d;
  const bin =
    Math.min(size - 1, Math.max(0, Math.floor(((t + 1) * size) / 2))) * size +
    Math.min(size - 1, Math.max(0, Math.floor(((s + 1) * size) / 2)));
  return sign > 0 ? bin : 2 * size * size - 1 - bin;
}
/** Pure material preparation; never evaluates lights or camera. */
export function buildNormalMaps(
  scene: Scene,
  geometry: GeometryBuffers,
  matrices: readonly Float32Array[],
  size: 4 | 8,
): NormalMapCache {
  const count = scene.packed.length / 36;
  if (count * 80 > 64 * 1024 * 1024)
    throw new RenderError('RND-E008', 'Normal-map cache exceeds64MiB');
  const data = new Float32Array(Math.max(4, count * 20));
  const result: NormalMapCache = { data, clusters: 0, occupiedBins: 0, preparationMs: 0 };
  if (!scene.bvh) return result;
  const normals = new Float64Array(count * 3);
  const colors = new Float64Array(count * 3);
  const areas = new Float64Array(count);
  for (let t = 0; t < count; t++) {
    if (scene.packed[t * 36 + 7] === 2) continue; // Native BALL: exact fallback.
    const id = scene.attributes[t * 4 + 3] ?? 0xffffffff;
    const material = geometry.materials?.[id];
    if (
      id !== 0xffffffff &&
      (!material ||
        material.glossiness !== 1 ||
        material.reflectivity !== 0 ||
        material.metallicity !== 0 ||
        material.transmission !== 0 ||
        material.emission.some((v) => v !== 0))
    )
      continue;
    const triangle = triangleGeometry(scene, matrices, t);
    if (!triangle) continue;
    areas[t] = triangle.area;
    normals.set(triangle.normal, t * 3);
    if (material) colors.set(material.baseColor, t * 3);
    else {
      const a = t * 36;
      const w = t * 12;
      const mean = (k: number) =>
        ((scene.packed[a + 8 + k] ?? 0) +
          (scene.packed[a + 20 + k] ?? 0) +
          (scene.packed[a + 32 + k] ?? 0)) /
        3;
      const h = ((scene.tints[w] ?? 0) + (scene.tints[w + 4] ?? 0) + (scene.tints[w + 8] ?? 0)) / 3;
      const l =
        ((scene.tints[w + 1] ?? 0) + (scene.tints[w + 5] ?? 0) + (scene.tints[w + 9] ?? 0)) / 3;
      colors.set(tintColor([mean(0), mean(1), mean(2)], h, l), t * 3);
    }
  }
  const nodes = new Uint32Array(scene.bvh.nodes);
  const begin = new Uint32Array(scene.bvh.nodeCount);
  const end = new Uint32Array(scene.bvh.nodeCount);
  const eligible = new Uint8Array(scene.bvh.nodeCount);
  for (let node = scene.bvh.nodeCount - 1; node >= 0; node--) {
    const leaf = nodes[node * 8 + 7] ?? 0;
    if (leaf) {
      begin[node] = leaf >>> 3;
      end[node] = (leaf >>> 3) + (leaf & 7);
      eligible[node] = +scene.bvh.indices
        .subarray(begin[node], end[node])
        .every((t) => (areas[t] ?? 0) > 0);
    } else {
      const left = node + 1;
      const right = nodes[left * 8 + 3] ?? 0;
      begin[node] = begin[left] ?? 0;
      end[node] = end[right] ?? 0;
      eligible[node] = +(!!eligible[left] && !!eligible[right]);
    }
  }
  let at = count;
  const emit = (ids: readonly number[]) => {
    const bins = new Map<number, number[]>();
    for (const t of [...ids].sort((a, b) => a - b))
      for (const sign of [1, -1]) {
        const n = Array.from(normals.subarray(t * 3, t * 3 + 3), (v) => v * sign);
        const key = normalBin(n, size);
        const area = areas[t] ?? 0;
        const bin = bins.get(key) ?? [0, 0, 0, 0, 0, 0, 0];
        for (let a = 0; a < 3; a++) {
          bin[a] = (bin[a] ?? 0) + (n[a] ?? 0) * area;
          bin[4 + a] = (bin[4 + a] ?? 0) + (colors[t * 3 + a] ?? 0) * area;
        }
        bin[3] = (bin[3] ?? 0) + area;
        bins.set(key, bin);
      }
    const start = at;
    for (const [, bin] of [...bins].sort((a, b) => a[0] - b[0])) {
      if (!(Math.fround(bin[3] ?? 0) > 0))
        throw new RenderError('RND-E008', 'Normal-map area underflow');
      const length = Math.hypot(bin[0] ?? 0, bin[1] ?? 0, bin[2] ?? 0);
      data.set(
        [
          (bin[0] ?? 0) / length,
          (bin[1] ?? 0) / length,
          (bin[2] ?? 0) / length,
          bin[3] ?? 0,
          bin[4] ?? 0,
          bin[5] ?? 0,
          bin[6] ?? 0,
          0,
        ],
        at * 4,
      );
      at += 2;
    }
    for (const t of ids) data.set([start, bins.size, 0, 0], t * 4);
    result.clusters++;
    result.occupiedBins += bins.size;
  };
  for (let node = 0; node < scene.bvh.nodeCount; ) {
    const length = (end[node] ?? 0) - (begin[node] ?? 0);
    if (eligible[node] && length <= 64) {
      emit(Array.from(scene.bvh.indices.subarray(begin[node], end[node])));
      node = nodes[node * 8 + 3] ?? scene.bvh.nodeCount;
    } else node++;
  }
  if (!data.every(Number.isFinite)) throw new RenderError('RND-E008', 'Normal-map data overflow');
  return result;
}
