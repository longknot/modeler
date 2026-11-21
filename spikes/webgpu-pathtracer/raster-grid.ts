import type { MapSize } from './occlusion-maps.js';

// Centers inside the unit disk, row-major, using the persistent two-word ABI.
export function rasterGrid(size: MapSize) {
  const active = Array.from({ length: size * size }, (_, cell) => {
    const x = 2 * (cell % size) + 1 - size;
    const y = 2 * Math.floor(cell / size) + 1 - size;
    return x * x + y * y <= size * size;
  });
  const bits = [0, 0];
  for (let i = 0; i < active.length; i++)
    if (active[i]) bits[i >>> 5] = ((bits[i >>> 5] as number) | (1 << (i & 31))) >>> 0;
  return { active, bits, count: active.filter(Boolean).length };
}
