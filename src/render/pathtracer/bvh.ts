// Stackless object-split BVH. Preorder escape links permit stackless GPU traversal.
export interface Bvh {
  readonly nodes: ArrayBuffer;
  readonly indices: Uint32Array<ArrayBuffer>;
  readonly nodeCount: number;
  readonly maxDepth: number;
}

export function buildBvh(positions: Float32Array): Bvh {
  const count = Math.floor(positions.length / 12);
  if (!count || count >= 0x20000000) throw new Error('Unsupported BVH triangle count');
  const bounds = new Float32Array(count * 6);
  const centers = new Float32Array(count * 3);
  const indices = new Uint32Array(count);
  for (let tri = 0; tri < count; tri++) {
    indices[tri] = tri;
    for (let axis = 0; axis < 3; axis++) {
      const a = positions[tri * 12 + axis] as number;
      const b = positions[tri * 12 + 4 + axis] as number;
      const c = positions[tri * 12 + 8 + axis] as number;
      if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c))
        throw new Error('Nonfinite BVH positions');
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

  // Order by centroid, then by original triangle ID, even on a flat axis.
  // Partition only around the median. Small ranges are sorted completely
  // so each leaf inherits exactly the old order from its parent.
  function partition(first: number, limit: number, axis: number, middle: number) {
    let begin = first;
    let end = limit;
    const compare = (a: number, b: number) =>
      (centers[a * 3 + axis] as number) - (centers[b * 3 + axis] as number) || a - b;
    let budget = 2 * Math.floor(Math.log2(end - begin));
    while (end - begin > 12) {
      // Bound the work on adversarial pivot sequences.
      if (budget-- === 0) {
        indices.subarray(begin, end).sort(compare);
        return;
      }
      // Clamp the center sample between the endpoints (median of three).
      let low = indices[begin] as number;
      let high = indices[end - 1] as number;
      if (compare(low, high) > 0) [low, high] = [high, low];
      const sample = indices[(begin + end) >>> 1] as number;
      const pivot = compare(sample, low) < 0 ? low : compare(sample, high) > 0 ? high : sample;
      let left = begin;
      let right = end - 1;
      while (left <= right) {
        while (compare(indices[left] as number, pivot) < 0) left++;
        while (compare(indices[right] as number, pivot) > 0) right--;
        if (left > right) break;
        const id = indices[left] as number;
        indices[left++] = indices[right] as number;
        indices[right--] = id;
      }
      if (middle <= right) end = right + 1;
      else if (middle > left) begin = left;
      else return;
    }
    for (let i = begin + 1; i < end; i++) {
      const id = indices[i] as number;
      let j = i;
      while (j > begin && compare(indices[j - 1] as number, id) > 0) {
        indices[j] = indices[j - 1] as number;
        j--;
      }
      indices[j] = id;
    }
  }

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
      let axis = 0;
      for (let candidate = 1; candidate < 3; candidate++)
        if (
          (centroidHigh[candidate] as number) - (centroidLow[candidate] as number) >
          (centroidHigh[axis] as number) - (centroidLow[axis] as number)
        )
          axis = candidate;
      const middle = (begin + end) >>> 1;
      partition(begin, end, axis, middle);
      build(begin, middle, depth + 1);
      build(middle, end, depth + 1);
    }
    integers[node * 8 + 3] = nodeCount; // First node after this subtree.
  };
  build(0, count, 0);
  return { nodes: data.slice(0, nodeCount * 32), indices, nodeCount, maxDepth };
}
