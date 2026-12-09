import type { Bvh } from './bvh.js';
import { pyramidDirection } from './hemisphere-projection.js';

export const NORMAL_MAP_LIMIT = 256 * 1024 * 1024;
export const NORMAL_CONFIG_BYTES = 48 + 128 * 16;
export function validateNormalMaps(size: number, extent: number, angle: number, samples: number) {
  if (![4, 8].includes(size)) throw Error('Normal maps require 4 or 8 cells per side');
  if (![0.2, 0.4, 0.8, 1.6].includes(extent))
    throw Error('Normal map extent must be 0.2, 0.4, 0.8 or 1.6');
  if (![0.2, 0.4, 0.8].includes(angle)) throw Error('Normal map angle must be 0.2, 0.4 or 0.8');
  if (![1, 4, 16].includes(samples)) throw Error('Normal map light samples must be 1, 4 or 16');
}
/** Canonicalize first, so normals on cell/equator boundaries also have exact antipodes. */
export function normalBin(normal: readonly number[], size: number): number {
  const [x = 0, y = 0, z = 0] = normal;
  const d = Math.abs(x) + Math.abs(y) + Math.abs(z);
  if (!(d > 0) || !Number.isFinite(d) || ![4, 8].includes(size))
    throw Error('Invalid normal-map direction/size');
  const sign = Math.sign(z || x || y);
  const s = (sign * (x + y)) / d;
  const t = (sign * (x - y)) / d;
  const column = Math.min(size - 1, Math.max(0, Math.floor(((s + 1) * size) / 2)));
  const row = Math.min(size - 1, Math.max(0, Math.floor(((t + 1) * size) / 2)));
  const bin = row * size + column;
  return sign > 0 ? bin : size * size * 2 - 1 - bin;
}
export function normalDirections(size: number): Float32Array<ArrayBuffer> {
  if (![4, 8].includes(size)) throw Error('Normal maps require 4 or 8 cells per side');
  const result = new Float32Array(128 * 4);
  const half = size * size;
  for (let i = 0; i < half; i++) {
    const s = (2 * ((i % size) + 0.5)) / size - 1;
    const t = (2 * (Math.floor(i / size) + 0.5)) / size - 1;
    const n = pyramidDirection(s, t);
    result.set([...n, 0], i * 4);
    result.set([...n.map((v) => -v), 0], (2 * half - 1 - i) * 4);
  }
  return result;
}
export interface NormalMapData {
  data: Float32Array<ArrayBuffer>;
  config: Uint32Array<ArrayBuffer>;
  persistentBytes: number;
  clusters: number;
  mappedTriangles: number;
  entries: number;
  binCount: number;
}
/** Highest eligible nodes form a disjoint frontier. Packed units are vec4s (16B). */
export function buildNormalMapData(
  packed: Float32Array,
  bvh: Bvh,
  size: number,
  extent: number,
  maxBytes = NORMAL_MAP_LIMIT,
  material = false,
  materialId = 0,
): NormalMapData {
  validateNormalMaps(size, extent, 0.8, 4);
  const triangles = packed.length / 36;
  if (!Number.isInteger(triangles) || !triangles) throw Error('Invalid normal-map geometry');
  const nodes = new Uint32Array(bvh.nodes);
  const bounds = new Float32Array(bvh.nodes);
  const count = new Uint32Array(bvh.nodeCount);
  const eligible = new Uint8Array(bvh.nodeCount);
  const areas = new Float64Array(triangles);
  const bins = new Uint32Array(triangles);
  for (let t = 0; t < triangles; t++) {
    const at = t * 36;
    if ((packed[at + 7] ?? 0) >= 2) {
      if (materialId === 1) continue;
      throw Error('Normal maps do not support native BALL geometry');
    }
    const n = normalTriangleCross(packed, t);
    const area = Math.hypot(...n) * 0.5;
    if (area > 0 && Number.isFinite(area)) {
      areas[t] = area;
      bins[t] = normalBin(n, size);
    }
  }
  for (let i = bvh.nodeCount - 1; i >= 0; i--) {
    const leaf = nodes[i * 8 + 7] ?? 0;
    if (leaf & 7) {
      count[i] = leaf & 7;
      eligible[i] = 1;
      if (materialId === 1) count[i] = 0;
      for (let k = 0; k < (leaf & 7); k++) {
        const t = bvh.indices[(leaf >>> 3) + k] ?? 0;
        if (materialId === 1) {
          if ((areas[t] ?? 0) > 0 && packed[t * 36 + 7] === 1) count[i] = (count[i] ?? 0) + 1;
        } else if (!(areas[t] ?? 0) || packed[t * 36 + 7] !== materialId) eligible[i] = 0;
      }
    } else {
      const left = i + 1;
      const right = nodes[left * 8 + 3] ?? 0;
      count[i] = (count[left] ?? 0) + (count[right] ?? 0);
      eligible[i] = (eligible[left] ?? 0) & (eligible[right] ?? 0);
    }
  }
  const selected: number[] = [];
  for (let i = 0; i < bvh.nodeCount; ) {
    const edge = Math.max(
      ...[0, 1, 2].map((j) => (bounds[i * 8 + 4 + j] ?? 0) - (bounds[i * 8 + j] ?? 0)),
    );
    const mirrorLeaf = materialId === 1 && ((nodes[i * 8 + 7] ?? 0) & 7) !== 0;
    if (
      eligible[i] &&
      (count[i] ?? 0) >= (materialId === 1 ? 1 : 2) &&
      (count[i] ?? 0) <= 64 &&
      (edge <= extent || mirrorLeaf)
    ) {
      selected.push(i);
      i = nodes[i * 8 + 3] ?? bvh.nodeCount;
    } else i++;
  }
  const binCount = 2 * size * size;
  const clusters = selected.length;
  const mappedTriangles = selected.reduce((sum, i) => sum + (count[i] ?? 0), 0);
  const entries = mappedTriangles * 2;
  const mapOffset = clusters * 2;
  const cellsOffset = mapOffset + Math.ceil(triangles / 4);
  const rangesOffset = cellsOffset + clusters * binCount;
  const entriesOffset = rangesOffset + clusters * binCount;
  const samplesOffset = entriesOffset + entries;
  const fullBytes = Math.max(16, (material ? rangesOffset : samplesOffset + entries) * 16);
  const persistentBytes = Math.max(16, rangesOffset * 16);
  if (fullBytes + persistentBytes > maxBytes)
    throw Error('Normal map packed memory budget exceeded');
  const data = new Float32Array(fullBytes / 4);
  const ints = new Uint32Array(data.buffer);
  ints.fill(0xffffffff, mapOffset * 4, mapOffset * 4 + triangles);
  const lists: { triangle: number; side: number; area: number; cell: number }[] = [];
  selected.forEach((node, cluster) => {
    data.set(bounds.slice(node * 8, node * 8 + 3), cluster * 8);
    data.set(bounds.slice(node * 8 + 4, node * 8 + 7), cluster * 8 + 4);
    const end = nodes[node * 8 + 3] ?? bvh.nodeCount;
    const triangleIds: number[] = [];
    for (let i = node; i < end; i++) {
      const leaf = nodes[i * 8 + 7] ?? 0;
      for (let k = 0; k < (leaf & 7); k++) triangleIds.push(bvh.indices[(leaf >>> 3) + k] ?? 0);
    }
    if (material) triangleIds.sort((a, b) => a - b);
    for (const t of triangleIds) {
      if (materialId === 1 && (packed[t * 36 + 7] !== 1 || !(areas[t] ?? 0))) continue;
      ints[mapOffset * 4 + t] = cluster;
      const colour =
        materialId === 1
          ? normalTriangleCross(packed, t).map((v) => v / (2 * (areas[t] ?? 1)))
          : material
            ? normalTriangleColour(packed, t)
            : [0, 0, 0];
      for (let side = 0; side < 2; side++) {
        const bin = bins[t] ?? 0;
        const cell = cluster * binCount + (side === 0 ? bin : binCount - 1 - bin);
        const area = areas[t] ?? 0;
        if (material) {
          const at = (cellsOffset + cell) * 4;
          for (let j = 0; j < 3; j++)
            data[at + j] =
              (data[at + j] ?? 0) +
              (materialId === 1
                ? ((side === 0 ? 1 : -1) * (colour[j] ?? 0) + 1) * 0.5
                : (colour[j] ?? 0)) *
                area;
          data[at + 3] = (data[at + 3] ?? 0) + area;
        } else lists.push({ triangle: t, side, area, cell });
      }
    }
  });
  lists.sort((a, b) => a.cell - b.cell || a.triangle - b.triangle || a.side - b.side);
  lists.forEach((entry, i) => {
    const at = (entriesOffset + i) * 4;
    ints[at] = entry.triangle;
    ints[at + 1] = entry.side;
    data[at + 2] = entry.area;
    const range = (rangesOffset + entry.cell) * 4;
    if (ints[range + 1] === 0) ints[range] = i;
    ints[range + 1] = (ints[range + 1] ?? 0) + 1;
    const cell = (cellsOffset + entry.cell) * 4 + 3;
    data[cell] = (data[cell] ?? 0) + entry.area;
  });
  const config = new Uint32Array(NORMAL_CONFIG_BYTES / 4);
  config.set([
    size,
    clusters,
    triangles,
    entries,
    0,
    mapOffset,
    cellsOffset,
    rangesOffset,
    entriesOffset,
    samplesOffset,
    4,
    material ? 256 : 0,
  ]);
  new Float32Array(config.buffer).set(normalDirections(size), 12);
  return { data, config, persistentBytes, clusters, mappedTriangles, entries, binCount };
}

/** Same four albedo quadrature locations as the historical source bake, without lighting. */
export function normalTriangleColour(packed: Float32Array, triangle: number) {
  const colour = [0, 0, 0];
  for (const bary of [
    [1 / 3, 1 / 3, 1 / 3],
    [0.6, 0.2, 0.2],
    [0.2, 0.6, 0.2],
    [0.2, 0.2, 0.6],
  ])
    for (let j = 0; j < 3; j++) {
      let value = 0;
      for (let v = 0; v < 3; v++)
        value += (bary[v] ?? 0) * (packed[triangle * 36 + v * 12 + 8 + j] ?? 0);
      colour[j] = (colour[j] ?? 0) + Math.max(0, Math.min(1, value)) / 4;
    }
  return colour;
}
export function buildMaterialNormalMaps(
  packed: Float32Array,
  bvh: Bvh,
  size: number,
  extent: number,
  maxBytes = NORMAL_MAP_LIMIT,
) {
  return buildNormalMapData(packed, bvh, size, extent, maxBytes, true);
}

export const NORMAL_LIGHTINGS = ['material', 'baked'] as const;
export type NormalLighting = (typeof NORMAL_LIGHTINGS)[number];
export function validateNormalLighting(value: unknown): asserts value is NormalLighting {
  if (!NORMAL_LIGHTINGS.includes(value as NormalLighting))
    throw Error('Unknown normal-map lighting mode');
}

function normalTriangleCross(packed: Float32Array, t: number) {
  const at = t * 36;
  const a = [0, 1, 2].map((j) => (packed[at + 12 + j] ?? 0) - (packed[at + j] ?? 0));
  const b = [0, 1, 2].map((j) => (packed[at + 24 + j] ?? 0) - (packed[at + j] ?? 0));
  const n = [
    (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
    (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
    (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
  ];

  return n;
}
