import { sahSplitter } from './bvh-sah.js';
import type { BvhStrategy } from './bvh-strategy.js';
// Experiment-only object-split BVH. Preorder escape links permit stackless GPU traversal.
export interface Bvh {
  readonly nodes: ArrayBuffer;
  readonly indices: Uint32Array<ArrayBuffer>;
  readonly nodeCount: number;
  readonly maxDepth: number;
}

export function buildBvh(positions: Float32Array, strategy: BvhStrategy = 'median'): Bvh {
  if (strategy !== 'median' && strategy !== 'sah') throw Error('Unknown BVH builder');
  const count = Math.floor(positions.length / 12);
  if (!count || count >= 0x20000000) throw new Error('Unsupported BVH triangle count');
  const bounds = new Float32Array(count * 6);
  const centers = new Float32Array(count * 3);
  const indices = Uint32Array.from({ length: count }, (_, i) => i);
  for (let tri = 0; tri < count; tri++) {
    for (let axis = 0; axis < 3; axis++) {
      const a = positions[tri * 12 + axis] as number;
      const b = positions[tri * 12 + 4 + axis] as number;
      const c = positions[tri * 12 + 8 + axis] as number;
      if (![a, b, c].every(Number.isFinite)) throw new Error('Nonfinite BVH positions');
      const low = Math.min(a, b, c);
      const high = Math.max(a, b, c);
      bounds[tri * 6 + axis] = low;
      bounds[tri * 6 + axis + 3] = high;
      centers[tri * 3 + axis] = low * 0.5 + high * 0.5;
    }
  }
  const data = new ArrayBuffer((2 * count - 1) * 32);
  const floats = new Float32Array(data);
  const integers = new Uint32Array(data);
  const sah = strategy === 'sah' ? sahSplitter(bounds, centers, indices) : null;
  let nodeCount = 0;
  let maxDepth = 0;
  const build = (begin: number, end: number, depth: number): void => {
    const node = nodeCount++;
    maxDepth = Math.max(maxDepth, depth);
    const lower = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
    const upper = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
    const centroidLow = [
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
      Number.POSITIVE_INFINITY,
    ];
    const centroidHigh = [
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
    ];
    for (let i = begin; i < end; i++) {
      const tri = indices[i] as number;
      for (let axis = 0; axis < 3; axis++) {
        lower[axis] = Math.min(lower[axis] as number, bounds[tri * 6 + axis] as number);
        upper[axis] = Math.max(upper[axis] as number, bounds[tri * 6 + axis + 3] as number);
        centroidLow[axis] = Math.min(
          centroidLow[axis] as number,
          centers[tri * 3 + axis] as number,
        );
        centroidHigh[axis] = Math.max(
          centroidHigh[axis] as number,
          centers[tri * 3 + axis] as number,
        );
      }
    }
    for (let axis = 0; axis < 3; axis++) {
      const low = lower[axis] as number;
      const high = upper[axis] as number;
      // Conservative f32 bounds; triangles remain unchanged and retain original IDs.
      const padding = 1e-5 * Math.max(1, Math.abs(low), Math.abs(high));
      floats[node * 8 + axis] = low - padding;
      floats[node * 8 + axis + 4] = high + padding;
    }
    if (end - begin <= 4) {
      integers[node * 8 + 7] = (begin << 3) | (end - begin);
    } else {
      let middle = sah?.(begin, end, depth, centroidLow, centroidHigh) ?? null;
      if (middle === null) {
        let axis = 0;
        for (let candidate = 1; candidate < 3; candidate++)
          if (
            (centroidHigh[candidate] as number) - (centroidLow[candidate] as number) >
            (centroidHigh[axis] as number) - (centroidLow[axis] as number)
          )
            axis = candidate;
        indices
          .subarray(begin, end)
          .sort(
            (a, b) =>
              (centers[a * 3 + axis] as number) - (centers[b * 3 + axis] as number) || a - b,
          );
        middle = begin + Math.floor((end - begin) / 2);
      }
      build(begin, middle, depth + 1);
      build(middle, end, depth + 1);
    }
    integers[node * 8 + 3] = nodeCount; // First node after this subtree.
  };
  build(0, count, 0);
  return { nodes: data.slice(0, nodeCount * 32), indices, nodeCount, maxDepth };
}
