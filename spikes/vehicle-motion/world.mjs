import { createSurfaceIndex } from '../../dist/modeler.es.js';
import { distance, ground, route, yaw } from './physics.mjs';
import { cactusModel, courseMarkers, grassModel, rockModel, shadowModel } from './scenery.mjs';
import { emitTerrain } from './terrain.mjs';
const { sin, cos, PI } = Math;
export function landscape(gates) {
  let seed = 38525;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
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
  emitTerrain(tile);
  const shadow = shadowModel(false);
  const stalkShadow = shadowModel(true);
  const stone = rockModel(false);
  const mesa = rockModel(true);
  function rock(x, z, w, h, type = 0, solid = w >= 0.5) {
    if (!type && w > 0.23) shadow(tri, x - w * 0.3, z + w * 0.33, w, w * 0.75);
    const place = type ? mesa : stone;
    place(tri, x, ground(x, z), z, w, h, solid, rand);
  }
  // Layered horizon and the sculpted outcrops beside the circuit.
  for (let i = 0; i < 68; i++) {
    const a = (2 * PI * i) / 68;
    rock(65 + sin(a) * 350, 20 + cos(a) * 355, 35 + rand() * 53, 7 + rand() * 26, 1, false);
  }
  for (const [x, z, r, h] of [
    [-69, -16, 31, 43],
    [-42, -13, 12, 35],
    [-32, -11, 6, 25],
    [-39, -3, 6, 19],
    [-30, -108, 32, 28],
    [65, -26, 20, 27],
    [47, -8, 8, 26],
    [42, -4, 4, 19],
    [58, 8, 10, 14],
    [42, 68, 16, 24],
    [55, 94, 12, 14],
    [-31, 110, 12, 25],
    [195, 50, 37, 41],
    [95, 199, 30, 43],
    [144, -173, 39, 39],
    [35, -182, 39, 41],
    [231, -91, 24, 44],
    [83, -47, 9, 20],
    [120, -49, 17, 26],
  ])
    rock(x, z, r, h, 1);
  const plant = cactusModel();
  function cactus(x, z, h) {
    const y = ground(x, z) - 0.1;
    shadow(tri, x, z, 0.12 * h, 0.08 * h);
    stalkShadow(tri, x, z, h, h);
    plant(tri, x, y, z, h);
  }
  for (const e of [
    [-8.6, 52, 3.8],
    [11.6, 47, 2.7],
    [-13, 39, 2.2],
    [11, 22, 4],
    [-14, 9, 4.7],
    [8.3, 53, 1.4],
  ])
    cactus(...e);
  for (let i = 0; i < 1800; i++) {
    const x = rand() * 320 - 84;
    const z = rand() * 340 - 144;
    const d = distance(x, z);
    if (d < 7.7) continue;
    if (i < 220 && !(x > 6 && x < 11 && z > 42 && z < 57)) cactus(x, z, 1.3 + rand() * 3.4);
    else {
      if (x > 6 && x < 16 && z > 35 && z < 52) continue;
      const r = 0.16 + rand() ** 3 * Math.min(4.5, (d - 6) * 0.31);
      rock(x, z, r, r * (0.5 + rand() * 0.88));
    }
  }
  const tuft = grassModel();
  function grass(x, z, r) {
    tuft(tri, x, ground(x, z) - 0.06, z, r, rand);
  }
  for (let i = 0; i < 2400; i++) {
    const [a, b] = route[Math.floor(rand() * route.length)];
    const x = a + rand() * 35 - 17;
    const z = b + rand() * 35 - 17;
    const d = distance(x, z);
    if (d > 6.25 && i % 2) grass(x, z, 0.2 + rand() * 0.72);
    else if (d > 5.6) rock(x, z, 0.08 + rand() * 0.39, 0.1 + rand() * 0.32);
  }
  for (const [x, z, r] of [
    [-6.4, 56.2, 0.72],
    [6.9, 55, 0.7],
    [-6.9, 49, 0.55],
    [9, 43, 1.1],
    [-7.6, 54, 1.2],
    [9.8, 53, 1.6],
  ]) {
    grass(x, z, r);
    rock(x + 0.67, z + 0.4, r * 0.56, r * 0.42);
  }
  const { post, checkpoint, finish } = courseMarkers();
  gates.forEach(({ left, right }, i) => {
    const banner = i === gates.length - 1 ? finish : checkpoint;
    for (const [anchor, side] of [
      [left, -1],
      [right, 1],
    ]) {
      const [x, , z] = anchor.position;
      banner(tri, x, z, yaw(anchor.rotation), side);
    }
  });
  for (let i = 0; i < route.length; i += 4) {
    const [x, z] = route[i];
    const [xx, zz] = route[(i + 1) % route.length];
    const a = Math.atan2(xx - x, z - zz);
    for (const j of [-1, 1]) {
      const u = x + 6.46 * j * cos(a);
      const v = z + 6.46 * j * sin(a);
      post(tri, u, v, a);
    }
  }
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
