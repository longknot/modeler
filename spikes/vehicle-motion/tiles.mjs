import { createSurfaceIndex } from '../../dist/modeler.es.js';
import { emitTerrain } from './terrain.mjs';

export function createTiles(land) {
  // Group static triangles by horizontal tile, with conservative 3D bounds.
  // Large triangles may span several tiles. Always bound all three corners.
  const tiles = new Map();
  function tile(x, z) {
    const key = Math.floor(x / 48) + 1024 * Math.floor(z / 48);
    if (!tiles.has(key)) tiles.set(key, []);
    return tiles.get(key);
  }
  const obstacles = [];
  const tri = (a, b, c, color, solid = false) => {
    if (solid) for (const p of [a, b, c]) obstacles.push(...p, 1);
    const data = tile(a[0], a[2]);
    for (const p of [a, b, c]) data.push(p[0], p[1], p[2], color[0], color[1], color[2], -1, 0);
  };
  emitTerrain(tile, land);
  return { tri, finish };

  function finish() {
    const data = new Float32Array(Array.from(tiles.values()).reduce((n, t) => n + t.length, 0));
    const bounds = [];
    let start = 0;
    for (const vertices of tiles.values()) {
      const low = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
      const high = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
      for (let i = 0; i < vertices.length; i += 8) {
        for (let j = 0; j < 3; j++) {
          low[j] = Math.min(low[j], vertices[i + j]);
          high[j] = Math.max(high[j], vertices[i + j]);
        }
      }
      const center = low.map((v, j) => (v + high[j]) / 2);
      const radius = Math.hypot(...center.map((v, j) => v - low[j]));
      data.set(vertices, start);
      bounds.push({ start: start / 8, count: vertices.length / 8, center, radius });
      start += vertices.length;
    }
    // Only the posed position and bone streams participate in surface queries.
    return {
      data,
      bounds,
      obstacles: createSurfaceIndex({
        positions: Float32Array.from(obstacles),
        bones: new Uint16Array(obstacles.length / 4),
      }),
    };
  }
}
