import type { Bvh } from './bvh.js';
export type IndirectMode =
  | 'paths'
  | 'one-bounce'
  | 'normal-guided'
  | 'normal-maps'
  | 'bvh-proxies'
  | 'surface-probes'
  | 'hemisphere-maps';
export function validateIndirect(mode: unknown, angle: unknown, samples: unknown): void {
  if (
    ![
      'paths',
      'one-bounce',
      'bvh-proxies',
      'surface-probes',
      'hemisphere-maps',
      'normal-maps',
      'normal-guided',
    ].includes(mode as string)
  )
    throw Error('Unknown indirect mode');
  if (typeof angle !== 'number' || ![0.05, 0.1, 0.2, 0.4].includes(angle))
    throw Error('Proxy angle must be 0.05, 0.1, 0.2 or 0.4');
  if (typeof samples !== 'number' || ![1, 4, 16].includes(samples))
    throw Error('Proxy light samples must be 1, 4 or 16');
}
// Five vec4s/node: representative+area, normal+coherence, albedo+triangle,
// outgoing front RGB+eligibility, outgoing back RGB+triangle count.
export function buildDiffuseSummaries(packed: Float32Array, bvh: Bvh) {
  const data = new Float32Array(bvh.nodeCount * 20);
  const excluded = new Uint8Array(bvh.nodeCount);
  const nodes = new Uint32Array(bvh.nodes);
  let eligible = 0;
  for (let node = bvh.nodeCount - 1; node >= 0; node--) {
    const at = node * 20;
    let area = 0;
    let count = 0;
    let representative = -1;
    const normal = [0, 0, 0];
    const color = [0, 0, 0];
    const leaf = nodes[node * 8 + 7] as number;
    if ((leaf & 7) !== 0) {
      count = leaf & 7;
      for (let k = 0; k < count; k++) {
        const tri = bvh.indices[(leaf >>> 3) + k] as number;
        const t = tri * 36;
        if (packed[t + 7] !== 0) excluded[node] = 1;
        const a = [0, 1, 2].map((j) => (packed[t + 12 + j] as number) - (packed[t + j] as number));
        const b = [0, 1, 2].map((j) => (packed[t + 24 + j] as number) - (packed[t + j] as number));
        const cross = [
          (a[1] as number) * (b[2] as number) - (a[2] as number) * (b[1] as number),
          (a[2] as number) * (b[0] as number) - (a[0] as number) * (b[2] as number),
          (a[0] as number) * (b[1] as number) - (a[1] as number) * (b[0] as number),
        ];
        const size = Math.hypot(...cross) * 0.5;
        if (!(size > 0) || !Number.isFinite(size)) {
          excluded[node] = 1;
          continue;
        }
        if (representative < 0) representative = tri;
        area += size;
        for (let j = 0; j < 3; j++) {
          normal[j] = (normal[j] as number) + (cross[j] as number) * 0.5;
          const centroidColor =
            ((packed[t + 8 + j] as number) +
              (packed[t + 20 + j] as number) +
              (packed[t + 32 + j] as number)) /
            3;
          color[j] = (color[j] as number) + size * Math.max(0, Math.min(1, centroidColor));
        }
      }
    } else {
      const left = node + 1;
      const right = nodes[left * 8 + 3] as number;
      for (const child of [left, right]) {
        const c = child * 20;
        const childArea = data[c + 3] as number;
        excluded[node] = (excluded[node] as number) | (excluded[child] as number);
        count += data[c + 19] as number;
        area += childArea;
        if (representative < 0 && childArea > 0) representative = data[c + 11] as number;
        for (let j = 0; j < 3; j++) {
          normal[j] =
            (normal[j] as number) +
            (data[c + 4 + j] as number) * (data[c + 7] as number) * childArea;
          color[j] = (color[j] as number) + (data[c + 8 + j] as number) * childArea;
        }
      }
    }
    const length = Math.hypot(...normal);
    const coherence = area > 0 ? Math.min(1, length / area) : 0;
    if (representative >= 0)
      for (let j = 0; j < 3; j++)
        data[at + j] =
          ((packed[representative * 36 + j] as number) +
            (packed[representative * 36 + 12 + j] as number) +
            (packed[representative * 36 + 24 + j] as number)) /
          3;
    data[at + 3] = area;
    for (let j = 0; j < 3; j++) {
      data[at + 4 + j] = length > 0 ? (normal[j] as number) / length : 0;
      data[at + 8 + j] = area > 0 ? (color[j] as number) / area : 0;
    }
    data[at + 7] = coherence;
    data[at + 11] = Math.max(0, representative);
    data[at + 19] = count;
    if (count >= 8 && count <= 64 && area > 0 && coherence >= 0.9 && !excluded[node]) {
      data[at + 15] = 1;
      eligible++;
    }
  }
  if (!data.every(Number.isFinite)) throw Error('Nonfinite diffuse summaries');
  return { data, eligible };
}
