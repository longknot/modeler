import type { Vec3 } from '../ir/index.js';
export const BALL_LATITUDES = 16;
export const BALL_LONGITUDES = 32;
export const BALL_TRIANGLES = 2 * BALL_LONGITUDES * (BALL_LATITUDES - 1);
interface BallVertex {
  readonly direction: Vec3;
  readonly u: number;
  readonly v: number;
}
let cached: readonly BallVertex[] | undefined;
/** Unit topology shared by raster fallbacks/export. Exact poles/seam, outward winding. */
export function ballMesh(): readonly BallVertex[] {
  if (cached !== undefined) return cached;
  const point = (i: number, j: number): Vec3 => {
    if (i === 0) return [0, 1, 0];
    if (i === BALL_LATITUDES) return [0, -1, 0];
    const theta = (Math.PI * i) / BALL_LATITUDES;
    const phi = (2 * Math.PI * (j % BALL_LONGITUDES)) / BALL_LONGITUDES;
    return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
  };
  const result: BallVertex[] = [];
  for (let i = 0; i < BALL_LATITUDES; i++)
    for (let j = 0; j < BALL_LONGITUDES; j++) {
      // +Z is the middle of the map. Unwrap each wedge independently so
      // the coincident vertices at -Z use opposite edges of the image.
      const left = 0.75 - j / BALL_LONGITUDES;
      const u = left <= 0 ? left + 1 : left;
      const vertex = (row: number, step: number): BallVertex => ({
        direction: Object.freeze(point(row, j + step)),
        u: u - (row === 0 || row === BALL_LATITUDES ? 0.5 : step) / BALL_LONGITUDES,
        v: 1 - row / BALL_LATITUDES,
      });
      const a = vertex(i, 0);
      const b = vertex(i + 1, 0);
      const c = vertex(i + 1, 1);
      const d = vertex(i, 1);
      if (i < BALL_LATITUDES - 1) result.push(a, c, b);
      if (i > 0) result.push(a, d, c);
    }
  cached = Object.freeze(result.map((p) => Object.freeze(p)));
  return cached;
}
