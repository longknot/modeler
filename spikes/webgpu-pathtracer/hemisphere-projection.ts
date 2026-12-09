export const HEMISPHERE_PROJECTIONS = ['cube', 'fisheye', 'fisheye-bounds', 'pyramid'] as const;
export type HemisphereProjection = (typeof HEMISPHERE_PROJECTIONS)[number];
/** Upper octahedron, rotated diamond coordinates packed into the entire square. */
export function pyramidDirection(s: number, t: number): [number, number, number] {
  const u = (s + t) / 2;
  const v = (s - t) / 2;
  const z = Math.max(0, 1 - Math.abs(u) - Math.abs(v));
  const length = Math.hypot(u, v, z);
  return [u / length, v / length, z / length];
}
/** Uniform ABI: 256 vec4(direction, cosine-solid-angle weight); unused cells zero. */
export function buildPyramidGrid(size: number): Float32Array<ArrayBuffer> {
  if (size !== 8 && size !== 16) throw Error('Pyramid grid requires 8 or 16 cells per side');
  const data = new Float32Array(256 * 4);
  let sum = 0;
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const s = (2 * (x + 0.5)) / size - 1;
      const t = 1 - (2 * (y + 0.5)) / size;
      const u = (s + t) / 2;
      const v = (s - t) / 2;
      const z = 1 - Math.abs(u) - Math.abs(v);
      const length2 = u * u + v * v + z * z;
      const weight = z / (length2 * length2);
      const at = (y * size + x) * 4;
      data.set([...pyramidDirection(s, t), weight], at);
      sum += data[at + 3] ?? 0;
    }
  for (let i = 0; i < size * size; i++) data[i * 4 + 3] = ((data[i * 4 + 3] ?? 0) * Math.PI) / sum;
  return data;
}

export type HemisphereVisibility = 'raster' | 'rays';

/** Bound dispatch size while allowing enough independent receivers for occupancy. */
export function hemisphereRayBatchSize(size: number, patches: number) {
  const queries = patches > 200000 ? 512 : patches > 20000 ? 4096 : 16384;
  return Math.max(1, Math.min(64, Math.floor(queries / (size * size))));
}
