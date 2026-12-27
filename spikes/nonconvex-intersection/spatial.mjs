import { buildBvh } from '../../src/render/pathtracer/bvh.ts';
import { cartesian } from '../folded-seam/fold.mjs';

// Each bound stores a reference to the homogeneous point attaining it.
const axes = [0, 1, 2];
const less = (a, b, k) => a[k] * b[3] < b[k] * a[3];
export function enclose(points) {
  return {
    lo: axes.map((k) => points.reduce((a, b) => (less(a, b, k) ? a : b))),
    hi: axes.map((k) => points.reduce((a, b) => (less(a, b, k) ? b : a))),
  };
}
export function overlaps(a, b) {
  return axes.every((k) => !less(a.hi[k], b.lo[k], k) && !less(b.hi[k], a.lo[k], k));
}

export function tree(triangles) {
  const boxes = triangles.map(enclose);
  // The ray tracer supplies only the partition. Its padded GPU boxes
  // never participate in a rejection. Refit leaves and parents bottom up.
  const positions = new Float32Array(12 * triangles.length);
  for (const [i, t] of triangles.entries())
    for (const [j, p] of t.entries()) {
      positions.set(cartesian(p), 12 * i + 4 * j);
    }
  const { nodes, indices, nodeCount } = buildBvh(positions);
  const words = new Uint32Array(nodes);
  const list = new Array(nodeCount);
  for (let i = nodeCount - 1; i >= 0; i--) {
    const end = words[8 * i + 3];
    const packed = words[8 * i + 7];
    const ids = packed
      ? Array.from(indices.subarray(packed >>> 3, (packed >>> 3) + (packed & 7)))
      : null;
    const children = ids ? null : [list[i + 1], list[list[i + 1].end]];
    const bounds = ids ? ids.map((j) => boxes[j]) : children;
    list[i] = {
      ...enclose(bounds.flatMap((b) => [...b.lo, ...b.hi])),
      end,
      ids,
      children,
      size: end - i,
    };
  }
  return { boxes, list };
}

export function pairs(a, b, stats = {}) {
  const candidates = [];
  stats.allPairs = a.boxes.length * b.boxes.length;
  stats.pairTests = 0;
  stats.leafTests = 0;
  stats.nodePairs = 0;
  function visit(x, y) {
    stats.nodePairs++;
    if (!overlaps(x, y)) return;
    if (x.ids && y.ids) {
      // A slab leaf can span the whole solid even though most of its
      // triangles miss this patch. Reject each against the opposite leaf
      // once before testing it against the individual triangles inside.
      for (const j of y.ids) {
        if (x.ids.length > 1) {
          stats.leafTests++;
          if (!overlaps(x, b.boxes[j])) continue;
        }
        for (const i of x.ids) {
          stats.pairTests++;
          if (overlaps(a.boxes[i], b.boxes[j])) candidates.push([i, j]);
        }
      }
    } else if (x.size >= y.size) for (const child of x.children) visit(child, y);
    else for (const child of y.children) visit(x, child);
  }
  visit(a.list[0], b.list[0]);
  stats.candidates = candidates.length;
  return candidates.sort(([i, j], [k, l]) => i - k || j - l);
}

// Intersect three closed slabs with t >= 0. Scale the ray parameter by
// the common positive denominator of the origin. No rounded reciprocals.
function rayBox(box, p, d) {
  let near = 0n;
  let nearW = 1n;
  let far;
  let farW;
  for (const i of axes) {
    const v = d[i];
    const a = box.lo[i];
    const b = box.hi[i];
    if (v === 0n) {
      if (less(p, a, i) || less(b, p, i)) return false;
      continue;
    }
    const lo = v > 0n ? a : b;
    const hi = v > 0n ? b : a;
    const sign = v > 0n ? 1n : -1n;
    const l = sign * (lo[i] * p[3] - p[i] * lo[3]);
    const lw = sign * v * lo[3];
    const h = sign * (hi[i] * p[3] - p[i] * hi[3]);
    const hw = sign * v * hi[3];
    if (l * nearW > near * lw) {
      near = l;
      nearW = lw;
    }
    if (far === undefined || h * farW < far * hw) {
      far = h;
      farW = hw;
    }
    if (near * farW > far * nearW) return false;
  }
  return true;
}
export function rayCandidates({ boxes, list }, p, d) {
  const ids = [];
  for (let i = 0; i < list.length; ) {
    const node = list[i];
    if (!rayBox(node, p, d)) {
      i = node.end;
      continue;
    }
    if (node.ids) for (const id of node.ids) if (rayBox(boxes[id], p, d)) ids.push(id);
    i++;
  }
  return ids.sort((a, b) => a - b);
}
