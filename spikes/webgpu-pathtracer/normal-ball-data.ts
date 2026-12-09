import { type NormalMapData, normalBin } from './normal-map-data.js';
/** Append whole-sphere summaries without changing primitive IDs or tracing geometry. */
export function appendBallNormalMaps(
  packed: Float32Array,
  base: NormalMapData,
  size: number,
  maxBytes: number,
): NormalMapData {
  const balls: number[] = [];
  for (let t = 0; t < packed.length / 36; t++) if (packed[t * 36 + 7] === 3) balls.push(t);
  if (!balls.length) return base;
  const clusters = base.clusters + balls.length;
  const triangles = packed.length / 36;
  const bins = base.binCount;
  const map = clusters * 2;
  const cells = map + Math.ceil(triangles / 4);
  const end = cells + clusters * bins;
  if (base.data.byteLength + end * 16 > maxBytes)
    throw Error('BALL normal map memory budget exceeded');
  const data = new Float32Array(end * 4);
  const ints = new Uint32Array(data.buffer);
  const config = base.config.slice();
  data.set(base.data.subarray(0, base.clusters * 8));
  ints.set(
    new Uint32Array(base.data.buffer).subarray(
      (base.config[5] ?? 0) * 4,
      (base.config[5] ?? 0) * 4 + triangles,
    ),
    map * 4,
  );
  data.set(base.data.subarray((base.config[6] ?? 0) * 4), cells * 4);
  balls.forEach((triangle, index) => {
    const at = triangle * 36;
    const r = packed[at + 3] ?? 0;
    const cluster = base.clusters + index;
    if (!(r > 0) || !Number.isFinite(r)) throw Error('Invalid BALL radius in normal map');
    for (let j = 0; j < 3; j++) {
      data[cluster * 8 + j] = (packed[at + j] ?? 0) - r;
      data[cluster * 8 + 4 + j] = (packed[at + j] ?? 0) + r;
    }
    ints[map * 4 + triangle] = cluster;
    const mass = (4 * Math.PI * r * r) / 4096;
    for (let i = 0; i < 2048; i++) {
      const z = (i + 0.5) / 2048;
      const angle = i * 2.399963229728653;
      const radial = Math.sqrt(1 - z * z);
      const direction = [radial * Math.cos(angle), radial * Math.sin(angle), z];
      for (const sign of [1, -1]) {
        const n = direction.map((v) => v * sign);
        const bin = normalBin(n, size);
        const cell = (cells + cluster * bins + bin) * 4;
        for (let j = 0; j < 3; j++)
          data[cell + j] = (data[cell + j] ?? 0) + ((n[j] ?? 0) + 1) * 0.5 * mass;
        data[cell + 3] = (data[cell + 3] ?? 0) + mass;
      }
    }
  });
  config[1] = clusters;
  config[3] = (base.mappedTriangles + balls.length) * 2;
  config[5] = map;
  config[6] = cells;
  config[7] = end;
  config[8] = end;
  config[9] = end;
  return {
    ...base,
    data,
    config,
    persistentBytes: data.byteLength,
    clusters,
    mappedTriangles: base.mappedTriangles + balls.length,
    entries: (base.mappedTriangles + balls.length) * 2,
  };
}
