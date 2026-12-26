import type { GeometryBuffers } from '../geometry/index.js';

interface Range {
  first: number;
  count: number;
}
export type Visibility<T extends Range = Range> = (
  projection: Float32Array,
  bones: readonly Float32Array[] | undefined,
) => readonly T[];

const block = 256 * 3;
interface Node extends Range {
  run: number;
  size: number;
  bone: number;
  x0: number;
  y0: number;
  z0: number;
  x1: number;
  y1: number;
  z1: number;
  left?: Node;
  right?: Node;
}

// Keep leaf order identical to the vertex buffer, including material boundaries.
function hierarchy(g: GeometryBuffers, runs: readonly Range[]) {
  const leaves: Node[] = [];
  const p = g.positions;
  runs.forEach(({ first: start, count }, run) => {
    const end = start + count;
    for (let first = start; first < end; first += block) {
      const stop = Math.min(end, first + block);
      let bone = g.bones[first] as number;
      let x0 = Number.POSITIVE_INFINITY;
      let y0 = Number.POSITIVE_INFINITY;
      let z0 = Number.POSITIVE_INFINITY;
      let x1 = Number.NEGATIVE_INFINITY;
      let y1 = Number.NEGATIVE_INFINITY;
      let z1 = Number.NEGATIVE_INFINITY;
      for (let i = first; i < stop; i++) {
        if (g.bones[i] !== bone) bone = -1;
        const x = p[4 * i] as number;
        const y = p[4 * i + 1] as number;
        const z = p[4 * i + 2] as number;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        z0 = Math.min(z0, z);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
        z1 = Math.max(z1, z);
      }
      leaves.push({ size: 1, first, count: stop - first, bone, run, x0, y0, z0, x1, y1, z1 });
    }
  });
  function join(a: number, b: number): Node {
    if (b - a === 1) return leaves[a] as Node;
    // Pair aligned siblings so a coarser traversal can keep large gaps.
    const size = 2 ** Math.ceil(Math.log2(b - a));
    const mid = a + size / 2;
    const left = join(a, mid);
    const right = join(mid, b);
    return {
      size,
      left,
      right,
      first: left.first,
      count: left.count + right.count,
      run: left.run === right.run ? left.run : -1,
      bone: left.bone === right.bone ? left.bone : -1,
      x0: Math.min(left.x0, right.x0),
      y0: Math.min(left.y0, right.y0),
      z0: Math.min(left.z0, right.z0),
      x1: Math.max(left.x1, right.x1),
      y1: Math.max(left.y1, right.y1),
      z1: Math.max(left.z1, right.z1),
    };
  }
  return join(0, leaves.length);
}

// Bound the magnitude of intermediate float32 sums, even under cancellation.
function norm(m: Float32Array) {
  let n = 1;
  for (let i = 0; i < 4; i++)
    n = Math.max(
      n,
      Math.abs(m[i] as number) +
        Math.abs(m[i + 4] as number) +
        Math.abs(m[i + 8] as number) +
        Math.abs(m[i + 12] as number),
    );
  return n;
}

// Pull the canonical clip planes back into local space. Both backends use
// this projection before WebGPU's final [-w,w] to [0,w] depth conversion.
function planes(out: Float64Array, p: Float32Array, b: Float32Array) {
  for (let i = 0; i < 4; i++) {
    const x = b[4 * i] as number;
    const y = b[4 * i + 1] as number;
    const z = b[4 * i + 2] as number;
    const w = b[4 * i + 3] as number;
    const t =
      (p[3] as number) * x + (p[7] as number) * y + (p[11] as number) * z + (p[15] as number) * w;
    for (let j = 0; j < 3; j++) {
      const v =
        (p[j] as number) * x +
        (p[j + 4] as number) * y +
        (p[j + 8] as number) * z +
        (p[j + 12] as number) * w;
      out[j * 8 + i] = t + v;
      out[j * 8 + 4 + i] = t - v;
    }
  }
}

function classify(node: Node, clip: Float64Array, scale: number) {
  const { x0, y0, z0, x1, y1, z1 } = node;
  const bound = scale * Math.max(1, -x0, -y0, -z0, x1, y1, z1);
  // Allow for two mat4 multiplies, the plane sum and depth remapping.
  if (!(bound < 1e38)) return 0;
  const margin = bound * 4e-6;
  let inside = 1;
  for (let i = 0; i < 24; i += 4) {
    const x = clip[i] as number;
    const y = clip[i + 1] as number;
    const z = clip[i + 2] as number;
    const w = clip[i + 3] as number;
    if (x * (x < 0 ? x0 : x1) + y * (y < 0 ? y0 : y1) + z * (z < 0 ? z0 : z1) + w < -margin)
      return -1;
    if (x * (x < 0 ? x1 : x0) + y * (y < 0 ? y1 : y0) + z * (z < 0 ? z1 : z0) + w <= margin)
      inside = 0;
  }
  return inside;
}

/** Build once at upload. The query consumes only bounds and the current pass matrices. */
export function visibility<T extends Range>(g: GeometryBuffers, runs: readonly T[]): Visibility<T> {
  if (g.bones.length < block || g.bones.length % 3 || !runs.length) return () => runs;
  const root = hierarchy(g, runs);
  const clip = new Float64Array(24);
  return (projection, bones) => {
    if (!bones?.length) return runs;
    const visible: T[] = [];
    const magnitude = norm(projection);
    let lastBone = -1;
    let scale = 0;
    let lastRun = -1;
    let groupSize = 1;
    const limit = runs.length + 32;
    function visit(node: Node) {
      if (visible.length > limit) return;
      const bone = bones?.[node.bone];
      let state = 0;
      if (bone) {
        if (lastBone !== node.bone) {
          planes(clip, projection, bone);
          lastBone = node.bone;
          scale = magnitude * norm(bone);
        }
        state = classify(node, clip, scale);
        if (state < 0) return;
      }
      if (node.left && node.right && (node.run < 0 || (state === 0 && node.size > groupSize))) {
        visit(node.left);
        visit(node.right);
        return;
      }
      const last = visible.at(-1);
      const run = runs[node.run] as T;
      if (last && node.run === lastRun && last.first + last.count === node.first) {
        last.count += node.count;
      } else {
        visible.push(
          node.count === run.count ? run : { ...run, first: node.first, count: node.count },
        );
        lastRun = node.run;
      }
    }
    // A dense canopy may have hundreds of tiny gaps. Trade some extra
    // triangles for fewer calls without discarding large, coherent savings.
    while (groupSize <= root.size) {
      visit(root);
      if (visible.length <= limit) return visible;
      visible.length = 0;
      lastRun = -1;
      groupSize *= 2;
    }
    return runs;
  };
}

export function plainVisibility(g: GeometryBuffers, cull: boolean) {
  const runs = [{ first: 0, count: g.bones.length }];
  return cull ? visibility(g, runs) : () => runs;
}
