import { encodeNormal24 } from './normal-direction.js';
import { NORMAL_MAP_LIMIT } from './normal-map-data.js';
export const NORMAL_STORAGES = ['dense', 'float', 'rgb8'] as const;
export type NormalStorage = (typeof NORMAL_STORAGES)[number];
export function validateNormalStorage(value: unknown): asserts value is NormalStorage {
  if (!NORMAL_STORAGES.includes(value as NormalStorage)) throw Error('Unknown normal-map storage');
}
/** Whole cache uses u32 lanes: float bits remain exact and metadata never passes through NaN arithmetic. */
export function packNormalCache(
  dense: Float32Array<ArrayBuffer>,
  sourceConfig: Uint32Array<ArrayBuffer>,
  storage: NormalStorage,
  maxBytes = NORMAL_MAP_LIMIT,
) {
  validateNormalStorage(storage);
  const clusters = sourceConfig[1] ?? 0;
  const triangles = sourceConfig[2] ?? 0;
  const bins = 2 * (sourceConfig[0] ?? 0) ** 2;
  const base = sourceConfig[6] ?? 0;
  if (
    ![4, 8].includes(sourceConfig[0] ?? 0) ||
    sourceConfig.length < 524 ||
    base < clusters * 2 + Math.ceil(triangles / 4) ||
    dense.length !== (base + clusters * bins) * 4
  )
    throw Error('Invalid normal cache layout');
  const descriptors = new Float32Array(clusters * 4);
  const meta = new Uint32Array(descriptors.buffer);
  let occupiedBins = 0;
  let maxOccupiedBins = 0;
  for (let cluster = 0; cluster < clusters; cluster++) {
    let count = 0;
    let area = 0;
    let scale = 0;
    for (let bin = 0; bin < bins; bin++) {
      const at = (base + cluster * bins + bin) * 4;
      const a = dense[at + 3] ?? 0;
      if (!Number.isFinite(a) || a < 0) throw Error('Invalid normal cache area');
      area = Math.fround(area + a);
      if (a === 0) continue;
      count++;
      for (let j = 0; j < 3; j++) {
        const flux = dense[at + j] ?? 0;
        const mean = flux / a;
        if (!Number.isFinite(mean) || mean < 0) throw Error('Invalid normal cache radiance');
        scale = Math.max(scale, mean);
      }
    }
    scale = Math.fround(scale);
    if (!Number.isFinite(scale) || !Number.isFinite(area))
      throw Error('Nonfinite normal cache scale/area');
    meta[cluster * 4 + 1] = count;
    descriptors[cluster * 4 + 2] = area;
    descriptors[cluster * 4 + 3] = scale;
    occupiedBins += count;
    maxOccupiedBins = Math.max(maxOccupiedBins, count);
  }
  const wordsPerEntry = storage === 'rgb8' ? 2 : 5;
  const words =
    storage === 'dense' ? dense.length : (base + clusters) * 4 + occupiedBins * wordsPerEntry;
  const bytes = Math.max(16, Math.ceil(words / 4) * 16);
  if (bytes > maxBytes) throw Error('Normal storage memory budget exceeded');
  const data = new Uint32Array(bytes / 4);
  const raw = new Uint32Array(dense.buffer, dense.byteOffset, dense.length);
  const f = new Float32Array(data.buffer);
  data.set(storage === 'dense' ? raw : raw.subarray(0, base * 4));
  // A representative primitive is only used by the isolated lookup benchmark.
  const found = new Uint8Array(clusters);
  const lookup = (sourceConfig[5] ?? 0) * 4;
  for (let t = 0; t < triangles; t++) {
    const cluster = raw[lookup + t] ?? 0xffffffff;
    if (cluster < clusters && !found[cluster]) {
      data[cluster * 8 + 3] = t;
      found[cluster] = 1;
    }
  }
  if (storage !== 'dense') {
    let entry = (base + clusters) * 4;
    data.set(meta, base * 4);
    for (let cluster = 0; cluster < clusters; cluster++) {
      data[(base + cluster) * 4] = entry;
      const scale = descriptors[cluster * 4 + 3] ?? 0;
      for (let bin = 0; bin < bins; bin++) {
        const at = (base + cluster * bins + bin) * 4;
        const area = dense[at + 3] ?? 0;
        if (area === 0) continue;
        if (storage === 'float') {
          data.set(raw.subarray(at, at + 4), entry);
          data[entry + 4] = bin;
        } else {
          let color = bin << 24;
          if (((sourceConfig[11] ?? 0) & 512) !== 0) {
            color |= encodeNormal24([0, 1, 2].map((j) => (2 * (dense[at + j] ?? 0)) / area - 1));
          } else
            for (let j = 0; j < 3; j++) {
              const mean = (dense[at + j] ?? 0) / area;
              const q =
                scale > 0 ? Math.round(255 * Math.sqrt(Math.max(0, Math.min(1, mean / scale)))) : 0;
              color |= q << (j * 8);
            }
          data[entry] = color >>> 0;
          f[entry + 1] = area;
        }
        entry += wordsPerEntry;
      }
    }
  }
  const config = sourceConfig.slice();
  config[11] = ((sourceConfig[11] ?? 0) & 0xffffff00) | NORMAL_STORAGES.indexOf(storage);
  return { data, config, occupiedBins, totalBins: clusters * bins, maxOccupiedBins };
}
