// Deterministic 16-bin SAH partitioning. Bounds/serialization remain in bvh.ts.
const BINS = 16;
function area(x: number, y: number, z: number) {
  return 2 * (x * y + y * z + z * x);
}
export function sahSplitter(bounds: Float32Array, centers: Float32Array, indices: Uint32Array) {
  const counts = new Uint32Array(BINS);
  const boxes = new Float64Array(BINS * 6);
  const prefixCount = new Uint32Array(BINS);
  const prefixArea = new Float64Array(BINS);
  const temporary = new Uint32Array(indices.length);
  return (
    begin: number,
    end: number,
    depth: number,
    low: readonly number[],
    high: readonly number[],
  ): number | null => {
    if (depth >= 32) return null;
    let bestCost = Number.POSITIVE_INFINITY;
    let bestAxis = -1;
    let bestBin = -1;
    let bestCount = 0;
    for (let axis = 0; axis < 3; axis++) {
      const minimum = low[axis] as number;
      const extent = (high[axis] as number) - minimum;
      if (!(extent > 0) || !Number.isFinite(extent)) continue;
      const scale = BINS / extent;
      if (!Number.isFinite(scale)) continue;
      counts.fill(0);
      for (let bin = 0; bin < BINS; bin++)
        for (let k = 0; k < 6; k++)
          boxes[bin * 6 + k] = k < 3 ? Number.POSITIVE_INFINITY : Number.NEGATIVE_INFINITY;
      for (let i = begin; i < end; i++) {
        const tri = indices[i] as number;
        const bin = Math.min(
          BINS - 1,
          Math.max(0, Math.floor(((centers[tri * 3 + axis] as number) - minimum) * scale)),
        );
        counts[bin] = (counts[bin] as number) + 1;
        for (let k = 0; k < 3; k++) {
          boxes[bin * 6 + k] = Math.min(
            boxes[bin * 6 + k] as number,
            bounds[tri * 6 + k] as number,
          );
          boxes[bin * 6 + 3 + k] = Math.max(
            boxes[bin * 6 + 3 + k] as number,
            bounds[tri * 6 + 3 + k] as number,
          );
        }
      }
      let count = 0;
      let x = Number.POSITIVE_INFINITY;
      let y = Number.POSITIVE_INFINITY;
      let z = Number.POSITIVE_INFINITY;
      let X = Number.NEGATIVE_INFINITY;
      let Y = Number.NEGATIVE_INFINITY;
      let Z = Number.NEGATIVE_INFINITY;
      for (let bin = 0; bin < BINS; bin++) {
        if (counts[bin]) {
          count += counts[bin] as number;
          x = Math.min(x, boxes[bin * 6] as number);
          y = Math.min(y, boxes[bin * 6 + 1] as number);
          z = Math.min(z, boxes[bin * 6 + 2] as number);
          X = Math.max(X, boxes[bin * 6 + 3] as number);
          Y = Math.max(Y, boxes[bin * 6 + 4] as number);
          Z = Math.max(Z, boxes[bin * 6 + 5] as number);
        }
        prefixCount[bin] = count;
        prefixArea[bin] = count ? area(X - x, Y - y, Z - z) : 0;
      }
      count = 0;
      x = Number.POSITIVE_INFINITY;
      y = Number.POSITIVE_INFINITY;
      z = Number.POSITIVE_INFINITY;
      X = Number.NEGATIVE_INFINITY;
      Y = Number.NEGATIVE_INFINITY;
      Z = Number.NEGATIVE_INFINITY;
      for (let bin = BINS - 1; bin > 0; bin--) {
        if (counts[bin]) {
          count += counts[bin] as number;
          x = Math.min(x, boxes[bin * 6] as number);
          y = Math.min(y, boxes[bin * 6 + 1] as number);
          z = Math.min(z, boxes[bin * 6 + 2] as number);
          X = Math.max(X, boxes[bin * 6 + 3] as number);
          Y = Math.max(Y, boxes[bin * 6 + 4] as number);
          Z = Math.max(Z, boxes[bin * 6 + 5] as number);
        }
        const left = prefixCount[bin - 1] as number;
        if (!left || !count) continue;
        const cost = (prefixArea[bin - 1] as number) * left + area(X - x, Y - y, Z - z) * count;
        // Fixed axis order, fixed descending split order, strict improvement resolves ties.
        if (Number.isFinite(cost) && cost < bestCost) {
          bestCost = cost;
          bestAxis = axis;
          bestBin = bin - 1;
          bestCount = left;
        }
      }
    }
    if (bestAxis < 0 || bestCount <= 0 || bestCount >= end - begin) return null;
    const minimum = low[bestAxis] as number;
    const scale = BINS / ((high[bestAxis] as number) - minimum);
    let left = begin;
    let right = begin + bestCount;
    for (let i = begin; i < end; i++) {
      const tri = indices[i] as number;
      const bin = Math.min(
        BINS - 1,
        Math.max(0, Math.floor(((centers[tri * 3 + bestAxis] as number) - minimum) * scale)),
      );
      temporary[bin <= bestBin ? left++ : right++] = tri;
    }
    if (left !== begin + bestCount || right !== end) return null;
    indices.set(temporary.subarray(begin, end), begin);
    return begin + bestCount;
  };
}
