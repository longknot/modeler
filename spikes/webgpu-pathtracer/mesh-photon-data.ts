import { buildPhotonCache, indexPhotonCells } from './photon-data.js';
/** Four independent density estimates share one binding. Header.w=-4 identifies the banks. */
export function buildDepthPhotonCache(
  records: Float32Array,
  radius: number,
  launches: number,
  indexed: boolean,
) {
  const depthCounts = [0, 0, 0, 0];
  for (let at = 0; at < records.length; at += 12) {
    if (records[at + 7] !== 1) continue;
    const depth = records[at + 3] ?? 0;
    if (!Number.isInteger(depth) || depth < 1 || depth > 4)
      throw Error('Invalid photon reflection depth');
    depthCounts[depth - 1] = (depthCounts[depth - 1] ?? 0) + 1;
  }
  const slots = depthCounts.map((count) => new Float32Array(count * 12));
  const used = [0, 0, 0, 0];
  for (let at = 0; at < records.length; at += 12) {
    if (records[at + 7] !== 1) continue;
    const d = (records[at + 3] ?? 0) - 1;
    const bank = slots[d];
    bank?.set(records.subarray(at, at + 12), (used[d] ?? 0) * 12);
    used[d] = (used[d] ?? 0) + 1;
  }
  const banks = slots.map((input) => {
    const cache = buildPhotonCache(input, radius, launches);
    return { ...cache, data: indexed ? indexPhotonCells(cache.data) : cache.data };
  });
  const data = new Float32Array(8 + banks.reduce((sum, b) => sum + b.data.length, 0));
  data.set([radius, 0, 0, -4]);
  let offset = 2;
  banks.forEach((bank, d) => {
    data[4 + d] = offset;
    data.set(bank.data, offset * 4);
    offset += bank.data.length / 4;
  });
  return {
    data,
    count: depthCounts.reduce((sum, n) => sum + n, 0),
    buckets: banks.reduce((sum, b) => sum + b.buckets, 0),
    depthCounts,
  };
}
