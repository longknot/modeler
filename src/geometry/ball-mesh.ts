import type { Vec3 } from '../ir/index.js';
export const BALL_LATITUDES = 16;
export const BALL_LONGITUDES = 32;
export const BALL_TRIANGLES = 2 * BALL_LONGITUDES * (BALL_LATITUDES - 1);
let cached: readonly Vec3[] | undefined;
/** Unit topology shared by raster fallbacks/export. Exact poles/seam, outward winding. */
export function ballMesh(): readonly Vec3[] {
  if (cached !== undefined) return cached;
  const point = (i: number, j: number): Vec3 => {
    if (i === 0) return [0, 1, 0];
    if (i === BALL_LATITUDES) return [0, -1, 0];
    const theta = (Math.PI * i) / BALL_LATITUDES;
    const phi = (2 * Math.PI * (j % BALL_LONGITUDES)) / BALL_LONGITUDES;
    return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
  };
  const result: Vec3[] = [];
  for (let i = 0; i < BALL_LATITUDES; i++)
    for (let j = 0; j < BALL_LONGITUDES; j++) {
      const a = point(i, j);
      const b = point(i + 1, j);
      const c = point(i + 1, j + 1);
      const d = point(i, j + 1);
      if (i < BALL_LATITUDES - 1) result.push(a, c, b);
      if (i > 0) result.push(a, d, c);
    }
  cached = Object.freeze(result.map((p) => Object.freeze(p)));
  return cached;
}
