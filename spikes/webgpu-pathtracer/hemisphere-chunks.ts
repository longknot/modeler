export interface HemisphereDispatch {
  offset: number;
  count: number;
  slot: number;
}
export interface HemisphereSubmission {
  gpuMs: number | null;
  readbacks: number;
  elapsedMs: number;
}
export interface HemisphereChunkStats {
  dispatches: number;
  submissions: number;
  readbacks: number;
  gpuMs: number | null;
}
export const HEMISPHERE_CHUNK_SLOTS = 8;
/** Sum pass intervals, excluding queue/host gaps and the unused query slots. */
export function sumHemisphereTimes(values: BigUint64Array, count: number) {
  if (values.length < count * 8) return null;
  let total = 0;
  for (let i = 0; i < count; i++) {
    const begin = values[i * 8] ?? 0n;
    const end = values[i * 8 + 1] ?? 0n;
    if (end < begin) return null;
    total += Number(end - begin) / 1e6;
  }
  return total;
}
export function packHemisphereParameters(
  entries: HemisphereDispatch[],
  stride: number,
  make: (entry: HemisphereDispatch) => Uint32Array<ArrayBuffer>,
) {
  if (stride < 48 || stride % 4) throw Error('Invalid hemisphere parameter stride');
  const bytes = new Uint8Array(stride * entries.length);
  for (const entry of entries) {
    const value = make(entry);
    if (value.byteLength !== 48) throw Error('Hemisphere parameters must be 48 bytes');
    bytes.set(
      new Uint8Array(value.buffer, value.byteOffset, value.byteLength),
      entry.slot * stride,
    );
  }
  return bytes;
}
/** Serial bounded scheduling shared by source lighting and view visibility. */
export async function runHemisphereChunks(options: {
  total: number;
  step: number;
  batched: boolean;
  current: () => boolean;
  submit: (entries: HemisphereDispatch[]) => Promise<HemisphereSubmission | null>;
  progress?: (stats: HemisphereChunkStats) => void;
  yield: () => Promise<void>;
}): Promise<HemisphereChunkStats | null> {
  let offset = 0;
  let chunkSize = 1;
  let sinceYield = 0;
  let validTimings = true;
  let gpuTotal = 0;
  const stats: HemisphereChunkStats = { dispatches: 0, submissions: 0, readbacks: 0, gpuMs: null };
  while (offset < options.total) {
    if (!options.current()) return null;
    const entries: HemisphereDispatch[] = [];
    for (let slot = 0; slot < chunkSize && offset < options.total; slot++) {
      const count = Math.min(options.step, options.total - offset);
      entries.push({ offset, count, slot });
      offset += count;
    }
    const result = await options.submit(entries);
    if (!result || !options.current()) return null;
    stats.dispatches += entries.length;
    stats.submissions++;
    stats.readbacks += result.readbacks;
    validTimings &&= result.gpuMs !== null;
    gpuTotal += result.gpuMs ?? 0;
    stats.gpuMs = validTimings ? gpuTotal : null;
    options.progress?.({ ...stats });
    const perDispatch = (result.gpuMs ?? result.elapsedMs) / entries.length;
    chunkSize = options.batched
      ? Math.max(1, Math.min(HEMISPHERE_CHUNK_SLOTS, Math.floor(20 / Math.max(0.1, perDispatch))))
      : 1;
    sinceYield += entries.length;
    if (options.batched || sinceYield >= 16) {
      await options.yield();
      if (!options.current()) return null;
      sinceYield = 0;
    }
  }
  return stats;
}
