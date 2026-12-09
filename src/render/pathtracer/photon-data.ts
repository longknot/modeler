import type { GeometryBuffers } from '../../geometry/types.js';
import { RenderError } from '../types.js';
import { type Scene, refit, triangleGeometry } from './scene.js';
export interface PhotonTargets {
  data: Float32Array;
  lookup: Float32Array;
  count: number;
}
export interface PhotonCache {
  data: Float32Array;
  targets: number;
  launches: number;
  deposits: number;
  depthDeposits: [number, number, number, number];
  preparationMs: number;
}
const LIMIT = 64 * 1048576;
function invalid(message: string): never {
  throw new RenderError('RND-E008', message);
}
export function buildPhotonTargets(
  scene: Scene,
  geometry: GeometryBuffers,
  matrices: readonly Float32Array[],
  radius: number,
  launches: number,
): PhotonTargets {
  const count = scene.packed.length / 36;
  if (count > 0xffffff || 16 + 4 * count + 48 * launches > LIMIT)
    invalid('Photon bake capacity exceeds64MiB');
  const bounds = new Float32Array(refit(scene, matrices));
  for (let node = 0; node < (scene.bvh?.nodeCount ?? 0); node++)
    for (const k of [0, 1, 2, 4, 5, 6])
      if (Math.abs(bounds[node * 8 + k] ?? 0) / (2 * radius) > 1048574)
        invalid('Photon cell coordinate limit exceeded');
  const rows: number[] = [];
  const lookup = new Float32Array(count);
  let total = 0;
  for (let t = 0; t < count; t++) {
    const material = geometry.materials?.[scene.attributes[t * 4 + 3] ?? 0xffffffff];
    if (
      !material ||
      material.transmission !== 0 ||
      material.glossiness !== 1 ||
      (material.metallicity !== 1 && !(material.reflectivity === 1 && material.metallicity === 0))
    )
      continue;
    const at = t * 36;
    const ball = scene.packed[at + 7] === 2;
    const triangle = ball ? null : triangleGeometry(scene, matrices, t);
    const r = scene.packed[at + 3] ?? 0;
    const area = Math.fround(ball ? 4 * Math.PI * r * r : (triangle?.area ?? 0));
    if (!(area > 0) || (ball && r <= 1e-4)) continue;
    const next = Math.fround(total + area);
    if (!Number.isFinite(next) || next <= total)
      invalid('Photon target area CDF overflows or loses mass');
    if (16 + rows.length * 4 + 64 + Math.ceil(count / 4) * 16 + 48 * launches > LIMIT)
      invalid('Photon bake capacity exceeds64MiB');
    total = next;
    lookup[t] = 1;
    rows.push(t, +ball, area, total);
    if (ball) rows.push(...scene.packed.subarray(at, at + 4), 0, 0, 0, 0, 0, 0, 0, 0);
    else for (const p of triangle?.points ?? []) rows.push(...p, 1);
  }
  const targets = rows.length / 16;
  const base = 1 + targets * 4 + Math.ceil(count / 4);
  const data = new Float32Array(base * 4);
  data.set([targets, total, launches, base, ...rows]);
  data.set(lookup, (1 + targets * 4) * 4);
  if (!data.every(Number.isFinite)) invalid('Photon target numeric overflow');
  return { data, lookup, count: targets };
}
export function photonHash(x: number, y: number, z: number, buckets: number): number {
  const hash = (n: number) => {
    let v = n >>> 0;
    v ^= v >>> 16;
    v = Math.imul(v, 0x7feb352d);
    v ^= v >>> 15;
    v = Math.imul(v, 0x846ca68b);
    return (v ^ (v >>> 16)) >>> 0;
  };
  return hash((x >>> 0) ^ hash(y >>> 0) ^ hash(Math.imul(z, 0x9e3779b9))) & (buckets - 1);
}
export function buildPhotonIndex(
  raw: Float32Array,
  radius: number,
  lookup: Float32Array,
  maximum: number,
): PhotonCache {
  if (raw.length % 12 || !raw.every(Number.isFinite)) invalid('Nonfinite/invalid photon output');
  const inverse = Math.fround(1 / (2 * radius));
  const entries: { id: number; cell: number[]; bucket: number }[] = [];
  let buckets = 16;
  while (buckets < Math.min(raw.length / 12, 65536)) buckets *= 2;
  const depths: [number, number, number, number] = [0, 0, 0, 0];
  for (let i = 0; i < raw.length / 12; i++) {
    const depth = raw[i * 12 + 3] ?? 0;
    if (depth === 0) continue;
    if (!Number.isInteger(depth) || depth < 1 || depth > maximum)
      invalid('Invalid photon reflection depth');
    const cell = [0, 1, 2].map((k) => Math.floor(Math.fround((raw[i * 12 + k] ?? 0) * inverse)));
    if (cell.some((v) => Math.abs(v) > 1048574)) invalid('Photon cell coordinate limit exceeded');
    if ([8, 9, 10].some((k) => (raw[i * 12 + k] ?? 0) < 0)) invalid('Negative photon flux');
    entries.push({
      id: i,
      cell,
      bucket: photonHash(cell[0] ?? 0, cell[1] ?? 0, cell[2] ?? 0, buckets),
    });
    depths[depth - 1] = (depths[depth - 1] ?? 0) + 1;
  }
  entries.sort(
    (a, b) =>
      a.bucket - b.bucket ||
      (a.cell[2] ?? 0) - (b.cell[2] ?? 0) ||
      (a.cell[1] ?? 0) - (b.cell[1] ?? 0) ||
      (a.cell[0] ?? 0) - (b.cell[0] ?? 0) ||
      a.id - b.id,
  );
  const lookupBase = 2 + buckets;
  const records = lookupBase + Math.ceil(lookup.length / 4);
  const bytes = (records + 4 * entries.length) * 16;
  if (bytes > LIMIT) invalid('Photon index exceeds64MiB');
  const data = new Float32Array(bytes / 4);
  data.set([radius, inverse, buckets, entries.length, records, lookupBase, lookup.length, maximum]);
  data.set(lookup, lookupBase * 4);
  entries.forEach((entry, i) => {
    const b = (2 + entry.bucket) * 4;
    if (!data[b + 1]) data[b] = i;
    data[b + 1] = (data[b + 1] ?? 0) + 1;
    const base = records * 4 + i * 16;
    data.set(raw.subarray(entry.id * 12, entry.id * 12 + 12), base);
    data.set([...entry.cell, 0], base + 12);
  });
  return {
    data,
    targets: 0,
    launches: raw.length / 12,
    deposits: entries.length,
    depthDeposits: depths,
    preparationMs: 0,
  };
}
function contribution(
  position: readonly number[],
  normal: readonly number[],
  p: readonly number[],
  n: readonly number[],
  flux: readonly number[],
  radius: number,
  depth: number,
  maximum: number,
): number[] {
  if (depth <= 0 || depth > maximum) return [0, 0, 0];
  const delta = p.map((v, k) => v - (position[k] ?? 0));
  const d = Math.hypot(...delta);
  if (
    d >= radius ||
    n.reduce((s, v, k) => s + v * (normal[k] ?? 0), 0) < 0.95 ||
    Math.abs(delta.reduce((s, v, k) => s + v * (normal[k] ?? 0), 0)) > Math.max(0.0004, 0.1 * d)
  )
    return [0, 0, 0];
  return flux.map((v) => (v * (1 - d / radius) * 3) / (Math.PI * radius * radius));
}
export function flatPhotonGather(
  raw: Float32Array,
  position: readonly number[],
  normal: readonly number[],
  radius: number,
  maximum: number,
): number[] {
  const sum = [0, 0, 0];
  for (let at = 0; at < raw.length; at += 12) {
    const rgb = contribution(
      position,
      normal,
      Array.from(raw.subarray(at, at + 3)),
      Array.from(raw.subarray(at + 4, at + 7)),
      Array.from(raw.subarray(at + 8, at + 11)),
      radius,
      raw[at + 3] ?? 0,
      maximum,
    );
    rgb.forEach((v, k) => {
      sum[k] = (sum[k] ?? 0) + v;
    });
  }
  return sum;
}
export function indexedPhotonGather(
  cache: PhotonCache,
  position: readonly number[],
  normal: readonly number[],
  maximum: number,
): number[] {
  const data = cache.data;
  const radius = data[0] ?? 0;
  const inv = data[1] ?? 0;
  const buckets = data[2] ?? 16;
  const base = position.map((v) => Math.floor(Math.fround(v * inv)));
  const sum = [0, 0, 0];
  for (let z = -1; z <= 1; z++)
    for (let y = -1; y <= 1; y++)
      for (let x = -1; x <= 1; x++) {
        const cell = [(base[0] ?? 0) + x, (base[1] ?? 0) + y, (base[2] ?? 0) + z];
        const b = 8 + photonHash(cell[0] ?? 0, cell[1] ?? 0, cell[2] ?? 0, buckets) * 4;
        for (let j = 0; j < (data[b + 1] ?? 0); j++) {
          const at = (data[4] ?? 0) * 4 + ((data[b] ?? 0) + j) * 16;
          if (cell.some((v, k) => v !== data[at + 12 + k])) continue;
          const rgb = contribution(
            position,
            normal,
            Array.from(data.subarray(at, at + 3)),
            Array.from(data.subarray(at + 4, at + 7)),
            Array.from(data.subarray(at + 8, at + 11)),
            radius,
            data[at + 3] ?? 0,
            maximum,
          );
          rgb.forEach((v, k) => {
            sum[k] = (sum[k] ?? 0) + v;
          });
        }
      }
  return sum;
}
