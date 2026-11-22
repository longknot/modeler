import type { Bvh } from './bvh.js';
import { buildDiffuseSummaries } from './diffuse-summary.js';
export type ProbeVector = readonly [number, number, number];
export const PROBE_HEADER = 4;
export const dot = (a: ProbeVector, b: ProbeVector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: ProbeVector, b: ProbeVector): ProbeVector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export const unit = (a: ProbeVector): ProbeVector => {
  const d = Math.hypot(...a);
  return d > 1e-15 ? [a[0] / d, a[1] / d, a[2] / d] : [0, 1, 0];
};
export const vector = (a: ArrayLike<number>, offset = 0): ProbeVector => [
  a[offset] ?? 0,
  a[offset + 1] ?? 0,
  a[offset + 2] ?? 0,
];
const sub = (a: ProbeVector, b: ProbeVector): ProbeVector => [
  a[0] - b[0],
  a[1] - b[1],
  a[2] - b[2],
];
export function probeFaces(n: ProbeVector) {
  const t = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
  const b = cross(n, t);
  const neg = (v: ProbeVector): ProbeVector => [-v[0], -v[1], -v[2]];
  return [
    { right: t, up: b, forward: n },
    { right: neg(n), up: b, forward: t },
    { right: n, up: b, forward: neg(t) },
    { right: t, up: neg(n), forward: b },
    { right: t, up: n, forward: neg(b) },
  ];
}
export function validateProbeSettings(count: unknown, simplified: unknown) {
  if (typeof count !== 'number' || ![64, 256, 1024].includes(count))
    throw Error('Probe budget must be 64, 256 or 1024');
  if (typeof simplified !== 'boolean') throw Error('Probe simplification must be boolean');
}
function radical(index: number, base: number) {
  let result = 0;
  let weight = 1 / base;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    result += (i % base) * weight;
    weight /= base;
  }
  return result;
}
export interface ProbeData {
  cache: Float32Array<ArrayBuffer>;
  count: number;
  radius: number;
  cellSize: number;
  packed: Float32Array<ArrayBuffer>;
  bvh: Bvh;
  proxies: Float32Array<ArrayBuffer>;
  proxyNodes: Int32Array<ArrayBuffer>;
  proxyCount: number;
  triangleCount: number;
  mirrorCount: number;
}
export function buildProbeData(
  packed: Float32Array<ArrayBuffer>,
  bvh: Bvh,
  budget: number,
): ProbeData {
  validateProbeSettings(budget, true);
  const triangleCount = packed.length / 36;
  const area = new Float64Array(triangleCount);
  let total = 0;
  const mirrors: {
    p: ProbeVector;
    n: ProbeVector;
    first: number;
    last: number;
    color: ProbeVector;
  }[] = [];
  for (let i = 0; i < triangleCount; i++) {
    const at = i * 36;
    const a = vector(packed, at);
    const b = vector(packed, at + 12);
    const c = vector(packed, at + 24);
    const g = cross(sub(b, a), sub(c, a));
    const size = Math.hypot(...g) * 0.5;
    if (packed[at + 7] === 1 && size > 1e-15) {
      const n = unit(g);
      let group = mirrors.find(
        (m) =>
          m.last === i - 1 &&
          Math.abs(dot(m.n, n)) > 0.99999 &&
          Math.abs(dot(sub(a, m.p), m.n)) < 1e-5 &&
          m.color.every((v, j) => Math.abs(v - (packed[at + 8 + j] ?? 0)) < 1e-6),
      );
      if (!group) {
        group = { p: a, n, first: i, last: i, color: vector(packed, at + 8) };
        mirrors.push(group);
      }
      group.last = i;
    } else if (size > 1e-15 && Number.isFinite(size)) {
      total += size;
    }
    area[i] = total;
  }
  if (mirrors.length > 32) throw Error('Probe experiment supports at most 32 mirror planes');
  const count = total > 0 ? budget : 0;
  const bounds = new Float32Array(bvh.nodes);
  const lower = vector(bounds);
  const upper = vector(bounds, 4);
  const radius = count ? 2 * Math.sqrt(total / count) : 1;
  const minimum: ProbeVector = [lower[0] - radius, lower[1] - radius, lower[2] - radius];
  const expanded = upper.map((v, j) => v - (minimum[j] ?? 0) + radius);
  const cellSize = Math.max(radius, ...expanded.map((v) => v / 63));
  const dims = expanded.map((v) => Math.min(64, Math.ceil(v / cellSize) + 1));
  const cells = (dims[0] ?? 1) * (dims[1] ?? 1) * (dims[2] ?? 1);
  const gridOffset = PROBE_HEADER + count * 4;
  const indicesOffset = gridOffset + cells;
  const mirrorOffset = indicesOffset + Math.ceil(count / 4);
  const cache = new Float32Array((mirrorOffset + mirrors.length * 3) * 4);
  cache.set([
    ...minimum,
    count,
    radius,
    ...dims,
    gridOffset,
    indicesOffset,
    mirrorOffset,
    mirrors.length,
    cellSize,
    total,
    0,
    0,
  ]);
  const buckets = Array.from({ length: cells }, () => [] as number[]);
  let triangle = 0;
  for (let i = 0; i < count; i++) {
    const target = ((i + 0.5) * total) / count;
    while ((area[triangle] ?? 0) < target) triangle++;
    const t = triangle * 36;
    const root = Math.sqrt(radical(i + 1, 2));
    const v = radical(i + 1, 3);
    const bary = [1 - root, root * (1 - v), root * v];
    const p = [0, 0, 0];
    const normal = [0, 0, 0];
    for (let k = 0; k < 3; k++)
      for (let axis = 0; axis < 3; axis++) {
        p[axis] = (p[axis] ?? 0) + (bary[k] ?? 0) * (packed[t + k * 12 + axis] ?? 0);
        normal[axis] = (normal[axis] ?? 0) + (bary[k] ?? 0) * (packed[t + k * 12 + 4 + axis] ?? 0);
      }
    const geometric = unit(
      cross(
        sub(vector(packed, t + 12), vector(packed, t)),
        sub(vector(packed, t + 24), vector(packed, t)),
      ),
    );
    let n = Math.hypot(...normal) > 1e-12 ? unit(vector(normal)) : geometric;
    if (dot(n, geometric) < 0) n = [-n[0], -n[1], -n[2]];
    cache.set(
      [...p, radius, ...n, 1, 0, 0, 0, 0, ...geometric, triangle],
      (PROBE_HEADER + i * 4) * 4,
    );
    const xyz = p.map((x, j) =>
      Math.max(0, Math.min((dims[j] ?? 1) - 1, Math.floor((x - (minimum[j] ?? 0)) / cellSize))),
    );
    const cell = (xyz[0] ?? 0) + (dims[0] ?? 1) * ((xyz[1] ?? 0) + (dims[1] ?? 1) * (xyz[2] ?? 0));
    buckets[cell]?.push(i);
  }
  let cursor = 0;
  for (let i = 0; i < cells; i++) {
    const bucket = buckets[i] as number[];
    cache.set([cursor, bucket.length, 0, 0], (gridOffset + i) * 4);
    for (const index of bucket) cache[indicesOffset * 4 + cursor++] = index;
  }
  mirrors.forEach((m, i) =>
    cache.set([...m.p, m.first, ...m.n, m.last, ...m.color, 0], (mirrorOffset + i * 3) * 4),
  );
  const summaries = buildDiffuseSummaries(packed, bvh).data;
  const proxyNodes = new Int32Array(bvh.nodeCount);
  proxyNodes.fill(-1);
  const proxy: number[] = [];
  for (let i = 0; i < bvh.nodeCount; i++) {
    if (summaries[i * 20 + 15] !== 1) continue;
    const id = summaries[i * 20 + 11] ?? 0;
    const center = vector(summaries, i * 20);
    const tri = id * 36;
    const originalArea =
      Math.hypot(
        ...cross(
          sub(vector(packed, tri + 12), vector(packed, tri)),
          sub(vector(packed, tri + 24), vector(packed, tri)),
        ),
      ) * 0.5;
    const scale = Math.sqrt((summaries[i * 20 + 3] ?? 0) / originalArea);
    const lo = vector(bounds, i * 8);
    const hi = vector(bounds, i * 8 + 4);
    proxyNodes[i] = proxy.length / 12;
    for (let k = 0; k < 3; k++) {
      const q = vector(packed, tri + k * 12).map((x, j) =>
        Math.max(
          lo[j] ?? 0,
          Math.min(hi[j] ?? 0, (center[j] ?? 0) + (x - (center[j] ?? 0)) * scale),
        ),
      );
      proxy.push(...q, k === 0 ? id : 0);
    }
  }
  return {
    cache,
    count,
    radius,
    cellSize,
    packed,
    bvh,
    triangleCount,
    mirrorCount: mirrors.length,
    proxies: new Float32Array(proxy),
    proxyNodes,
    proxyCount: proxy.length / 12,
  };
}
export function selectProbeCut(
  data: ProbeData,
  p: ProbeVector,
  n: ProbeVector,
  simplified: boolean,
): Uint32Array<ArrayBuffer> {
  const result: number[] = [];
  const f = new Float32Array(data.bvh.nodes);
  const u = new Uint32Array(data.bvh.nodes);
  for (let node = 0; node < data.bvh.nodeCount; ) {
    const at = node * 8;
    const lo = vector(f, at);
    const hi = vector(f, at + 4);
    const end = u[at + 3] ?? node + 1;
    const center: ProbeVector = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
    const half: ProbeVector = [(hi[0] - lo[0]) / 2, (hi[1] - lo[1]) / 2, (hi[2] - lo[2]) / 2];
    if (dot(sub(center, p), n) + dot(half, [Math.abs(n[0]), Math.abs(n[1]), Math.abs(n[2])]) < 0) {
      node = end;
      continue;
    }
    const proxy = data.proxyNodes[node] ?? -1;
    const outside = p.some((v, j) => v < (lo[j] ?? 0) || v > (hi[j] ?? 0));
    if (
      simplified &&
      proxy >= 0 &&
      outside &&
      (2 * Math.hypot(...half)) / Math.hypot(...sub(center, p)) <= 0.05
    ) {
      result.push(data.triangleCount + proxy);
      node = end;
      continue;
    }
    const leaf = u[at + 7] ?? 0;
    const count = leaf & 7;
    if (!count) {
      node++;
      continue;
    }
    for (let i = 0; i < count; i++) result.push(data.bvh.indices[(leaf >>> 3) + i] ?? 0);
    node = end;
  }
  return new Uint32Array(result);
}
