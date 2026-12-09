import { planarPhotonTarget } from './planar-photon-target.js';
export type CausticMode =
  | 'mesh-paths'
  | 'mesh-photons'
  | 'mesh-path-only'
  | 'mesh-photon-only'
  | 'unified-paths'
  | 'unified-photons'
  | 'unified-path-only'
  | 'unified-photon-only'
  | 'paths'
  | 'photons'
  | 'path-only'
  | 'photon-only'
  | 'planar-paths'
  | 'planar'
  | 'planar-cached'
  | 'planar-only'
  | 'planar-cached-only'
  | 'planar-reference-only';
export function meshPhotons(mode: string): boolean {
  return mode.startsWith('mesh-');
}
export function unifiedPhotons(mode: string): boolean {
  return mode.startsWith('unified-') || meshPhotons(mode);
}
export function photonEstimate(mode: string): boolean {
  return [
    'photons',
    'photon-only',
    'unified-photons',
    'unified-photon-only',
    'mesh-photons',
    'mesh-photon-only',
  ].includes(mode);
}
export const PHOTON_CHUNK = 4096;
export function validateCaustics(mode: unknown, budget: unknown, radius: unknown): void {
  if (
    ![
      'mesh-paths',
      'mesh-photons',
      'mesh-path-only',
      'mesh-photon-only',
      'unified-paths',
      'unified-photons',
      'unified-path-only',
      'unified-photon-only',
      'paths',
      'photons',
      'path-only',
      'photon-only',
      'planar-paths',
      'planar',
      'planar-cached',
      'planar-only',
      'planar-cached-only',
      'planar-reference-only',
    ].includes(mode as string)
  )
    throw Error('Unknown caustic mode');
  if (typeof budget !== 'number' || !Number.isInteger(budget) || budget < 1 || budget > 262144)
    throw Error('Photon budget must be integer1..262144');
  if (typeof radius !== 'number' || ![0.1, 0.2, 0.4].includes(radius))
    throw Error('Photon radius must be0.1/0.2/0.4');
}
export interface PhotonTarget {
  readonly index: number;
  readonly probability: number;
  readonly cdf: number;
}
export function photonTargets(
  packed: Float32Array,
  light: readonly number[],
  radius: number,
  unified = false,
): PhotonTarget[] {
  const candidates: { index: number; weight: number }[] = [];
  for (let i = 0; i < packed.length; i += 36)
    if (packed[i + 7] === 3) {
      const d = Math.hypot(
        (packed[i] ?? 0) - (light[0] ?? 0),
        (packed[i + 1] ?? 0) - (light[1] ?? 0),
        (packed[i + 2] ?? 0) - (light[2] ?? 0),
      );
      const r = packed[i + 3] ?? 0;
      if (d <= r + radius + 0.0001) throw Error('Photon emitter must not overlap a mirror BALL');
      candidates.push({ index: i / 36, weight: (r * r) / (d * d) });
    } else if (unified && packed[i + 7] === 1) {
      const weight = planarPhotonTarget(packed, i, light, radius);
      if (weight !== null) candidates.push({ index: i / 36, weight });
    }
  if (candidates.length > 256) throw Error('Photon mode supports at most256 mirror targets');
  const total = candidates.reduce((sum, t) => sum + t.weight, 0);
  let cdf = 0;
  return candidates.map((t, i) => {
    const previous = cdf;
    cdf =
      i === candidates.length - 1
        ? 1
        : Math.fround(
            cdf +
              (total > 0 ? (0.9 * t.weight) / total : 0.9 / candidates.length) +
              0.1 / candidates.length,
          );
    return { index: t.index, cdf, probability: cdf - previous };
  });
}
/** Emitted flux per launch, including target and cone PDFs. Mirror tint applies later. */
export function photonFlux(
  intensity: readonly number[],
  lightRadius: number,
  cosine: number,
  omega: number,
  targetPdf: number,
  budget: number,
): number[] {
  return intensity.map(
    (v) => (v * omega * (lightRadius <= 0.0001 ? 1 : 4 * cosine)) / (targetPdf * budget),
  );
}
function hash(value: number): number {
  let x = value >>> 0;
  x ^= x >>> 16;
  x = Math.imul(x, 0x7feb352d);
  x ^= x >>> 15;
  x = Math.imul(x, 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}
export function photonCellHash(x: number, y: number, z: number, buckets: number): number {
  return hash((x >>> 0) ^ hash(y) ^ hash(Math.imul(z, 0x9e3779b9))) & (buckets - 1);
}
/** Deterministic compact spatial index. Input slots: position, normal+valid, flux. */
export function buildPhotonCache(records: Float32Array, radius: number, launches: number) {
  const valid: number[] = [];
  for (let i = 0; i < records.length; i += 12)
    if (records[i + 7] === 1) {
      if (!records.subarray(i, i + 12).every(Number.isFinite))
        throw Error('Nonfinite photon deposit');
      valid.push(i);
    }
  const buckets = Math.min(32768, 2 ** Math.ceil(Math.log2(Math.max(64, valid.length / 4))));
  const inverseCell = Math.fround(1 / Math.fround(radius));
  const cell = (value: number) => Math.floor(Math.fround(value * inverseCell));
  const bucket = (offset: number) =>
    photonCellHash(
      cell(records[offset] ?? 0),
      cell(records[offset + 1] ?? 0),
      cell(records[offset + 2] ?? 0),
      buckets,
    );
  const keys = new Map(valid.map((i) => [i, bucket(i)]));
  valid.sort((a, b) => (keys.get(a) ?? 0) - (keys.get(b) ?? 0) || a - b);
  const photonOffset = 2 + buckets;
  const data = new Float32Array((photonOffset + valid.length * 3) * 4);
  data.set([radius, radius, buckets, valid.length, photonOffset, launches, inverseCell, 0]);
  for (const [i, offset] of valid.entries()) {
    const at = 2 + (keys.get(offset) ?? 0);
    if (data[at * 4 + 1] === 0) data[at * 4] = i;
    data[at * 4 + 1] = (data[at * 4 + 1] ?? 0) + 1;
    data.set(records.subarray(offset, offset + 12), (photonOffset + i * 3) * 4);
    const record = (photonOffset + i * 3) * 4;
    data[record + 3] = cell(records[offset] ?? 0);
    data[record + 7] = cell(records[offset + 1] ?? 0);
    data[record + 11] = cell(records[offset + 2] ?? 0);
  }
  return { data, count: valid.length, buckets };
}

export type PhotonGather = 'reference' | 'indexed' | 'fixed' | 'cached';
export function validatePhotonGather(value: unknown): asserts value is PhotonGather {
  if (!['reference', 'indexed', 'fixed', 'cached'].includes(value as string))
    throw Error('Unknown photon gather mode');
}
/** Append exact-cell group ranges, retaining stable order inside each cell. */
export function indexPhotonCells(input: Float32Array): Float32Array<ArrayBuffer> {
  const count = input[3] ?? 0;
  const buckets = input[2] ?? 0;
  const offset = input[4] ?? 0;
  const cells: { bucket: number; point: number; cell: number[] }[] = [];
  for (let b = 0; b < buckets; b++) {
    const at = (2 + b) * 4;
    const first = input[at] ?? 0;
    const length = input[at + 1] ?? 0;
    for (let j = 0; j < length; j++) {
      const p = (offset + (first + j) * 3) * 4;
      cells.push({
        bucket: b,
        point: first + j,
        cell: [input[p + 3] ?? 0, input[p + 7] ?? 0, input[p + 11] ?? 0],
      });
    }
  }
  cells.sort(
    (a, b) =>
      a.bucket - b.bucket ||
      (a.cell[0] ?? 0) - (b.cell[0] ?? 0) ||
      (a.cell[1] ?? 0) - (b.cell[1] ?? 0) ||
      (a.cell[2] ?? 0) - (b.cell[2] ?? 0) ||
      a.point - b.point,
  );
  const groups: { bucket: number; first: number; count: number; cell: number[] }[] = [];
  cells.forEach((point, i) => {
    const previous = groups.at(-1);
    if (
      previous &&
      previous.bucket === point.bucket &&
      previous.cell.every((v, j) => v === point.cell[j])
    )
      previous.count++;
    else groups.push({ bucket: point.bucket, first: i, count: 1, cell: point.cell });
  });
  const groupOffset = offset + count * 3;
  const data = new Float32Array((groupOffset + groups.length * 2) * 4);
  data.set(input.subarray(0, offset * 4));
  data[7] = groupOffset;
  cells.forEach((point, i) =>
    data.set(
      input.subarray((offset + point.point * 3) * 4, (offset + point.point * 3 + 3) * 4),
      (offset + i * 3) * 4,
    ),
  );
  groups.forEach((g, i) => {
    const bucket = (2 + g.bucket) * 4;
    if (data[bucket + 3] === 0) data[bucket + 2] = i;
    data[bucket + 3] = (data[bucket + 3] ?? 0) + 1;
    data.set([...g.cell, g.first, g.count, 0, 0, 0], (groupOffset + i * 2) * 4);
  });
  return data;
}
