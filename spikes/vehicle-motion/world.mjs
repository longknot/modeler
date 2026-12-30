import { distance, gates, ground, heights, ox, oz, roads, route, side, step } from './physics.mjs';
const { sin, cos, PI } = Math;
const shades = new Map();
export function tint(code, k = 1) {
  if (!shades.has(code))
    shades.set(
      code,
      [0, 2, 4].map((i) => Number.parseInt(code.slice(i, i + 2), 16) / 255),
    );
  return shades.get(code).map((v) => k * v);
}
export function landscape() {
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
  const tri = (a, b, c, color) => {
    const data = tile(a[0], a[2]);
    for (const p of [a, b, c]) data.push(p[0], p[1], p[2], color[0], color[1], color[2], -1, 0);
  };
  const quad = (a, b, c, d, col) => {
    tri(a, b, c, col);
    tri(a, c, d, col);
  };
  for (let j = 0; j < side - 1; j++)
    for (let i = 0; i < side - 1; i++) {
      const a = j * side + i;
      const b = a + 1;
      const c = a + side;
      const d = c + 1;
      const data = tile(ox + i * step, oz + j * step);
      for (const k of [a, c, b, d, b, c]) {
        const h = heights[k];
        const light =
          1 +
          0.046 * ((heights[k - 1] ?? h) - (heights[k + 1] ?? h)) +
          0.053 * ((heights[k + side] ?? h) - (heights[k - side] ?? h));
        data.push(
          ox + (k % side) * step,
          h,
          oz + Math.floor(k / side) * step,
          light,
          0,
          0,
          roads[k],
          0,
        );
      }
    }
  function shadow(x, z, w, h) {
    const pt = (a, b) => [x + a, ground(x + a, z + b) + 0.027, z + b];
    const col = tint('954935', 0.93);
    quad(pt(-w, -h), pt(w, -h), pt(0.35 * w, h), pt(-1.65 * w, h), col);
  }
  // Irregular rings keep the strata continuous across sharp facets.
  function rock(x, z, w, h, type = 0) {
    const count = type ? 12 : 6;
    const p = Array.from({ length: count }, (_, i) => {
      const a = (2 * PI * (i + rand() * 0.32)) / count;
      const r = 0.82 + rand() * 0.28;
      return [cos(a) * r, sin(a) * r * (type ? 0.76 : 0.93), rand()];
    });
    let last;
    const y = ground(x, z);
    if (!type && w > 0.23) shadow(x - w * 0.3, z + w * 0.33, w, w * 0.75);
    const layers = type
      ? [
          [-0.52, 1.48, 'b55536'],
          [0.16, 1.13, 'b95235'],
          [0.26, 0.88, 'ce633a'],
          [0.29, 0.87, 'ff9c5e'],
          [0.32, 0.83, 'e77e46'],
          [0.56, 0.74, 'c65937'],
          [0.63, 0.69, 'ee8550'],
          [0.66, 0.68, 'ffad6e'],
          [0.69, 0.67, 'c85d44'],
          [0.73, 0.72, 'a94738'],
          [0.91, 0.68, 'd56743'],
          [0.99, 0.61, 'ed8b52'],
          [1, 0.51, 'ffbf74'],
        ]
      : [
          [-0.62, 1, '703b31'],
          [0.35, 1, '914633'],
          [0.84, 0.61, 'bb6240'],
          [1, 0.34, 'e48a59'],
        ];
    for (const [t, r, c] of layers) {
      const ring = p.map(([dx, dz, b]) => [
        x + dx * r * w,
        y + (t + (b - 0.5) * (type ? 0.045 : 0.26)) * h,
        z + dz * r * w,
      ]);
      if (last)
        for (let i = 0; i < count; i++) {
          const j = (i + 1) % count;
          const dx = ring[j][0] - ring[i][0];
          const dz = ring[j][2] - ring[i][2];
          const sun = (dz * 0.75 + dx * 0.7) / Math.hypot(dx, dz);
          const col = tint(c, 0.73 + 0.38 * sun + 0.13 * rand());
          quad(last[i], last[j], ring[j], ring[i], col);
        }
      last = ring;
    }
    for (let i = 1; i < count - 1; i++)
      tri(last[0], last[i], last[i + 1], tint(type ? 'ffa76a' : 'df8551'));
  }
  // Layered horizon and the sculpted outcrops beside the circuit.
  for (let i = 0; i < 68; i++) {
    const a = (2 * PI * i) / 68;
    rock(65 + sin(a) * 350, 20 + cos(a) * 355, 35 + rand() * 53, 7 + rand() * 26, 1);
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
  function stalk(x, y, z, r, h) {
    const pt = (i, t) => [
      x + cos((i * PI) / 3) * r * (t > 1 ? 0.53 : 1),
      y + h * t,
      z + sin((i * PI) / 3) * r * (t > 1 ? 0.53 : 1),
    ];
    for (let i = 0; i < 6; i++) {
      quad(
        pt(i, 0),
        pt(i + 1, 0),
        pt(i + 1, 1),
        pt(i, 1),
        tint(['597454', '385b4c', '254944', '42715c', '719555', '9da858'][i]),
      );
      tri(pt(i, 1), pt(i + 1, 1), [x, y + h + r * 0.7, z], tint('8c9951'));
    }
  }
  function cactus(x, z, h) {
    const y = ground(x, z) - 0.1;
    shadow(x, z, 0.12 * h, 0.08 * h);
    for (let k = 0; k < 6; k++) {
      const p = (n, u) => {
        const a = x + h * (u - n * 0.088);
        const b = z + h * n * 0.16;
        return [a, ground(a, b) + 0.041, b];
      };
      quad(p(k, -0.062), p(k, 0.062), p(k + 1, 0.062), p(k + 1, -0.062), tint('934633'));
    }
    stalk(x, y, z, h * 0.058, h);
    for (const j of [-1, 1]) {
      const u = h * (j < 0 ? 0.45 : 0.31);
      const w = h * 0.173;
      const b = x + w * j;
      stalk(b, y + u, z, h * 0.041, h * (j < 0 ? 0.34 : 0.32));
      quad(
        [x, y + u - 0.07 * h, z],
        [b, y + u - 0.03 * h, z],
        [b, y + u + 0.06 * h, z],
        [x, y + u + 0.03 * h, z],
        tint('395949'),
      );
      quad(
        [x, y + u + 0.03 * h, z],
        [b, y + u + 0.06 * h, z],
        [b, y + u + 0.085 * h, z],
        [x, y + u + 0.06 * h, z],
        tint('839354'),
      );
    }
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
  function grass(x, z, r) {
    const y = ground(x, z) - 0.06;
    for (let j = 0; j < 8; j++) {
      const k = rand() * PI * 2;
      const t = r * (0.48 + rand() * 0.7);
      tri(
        [x - r * 0.18, y, z],
        [x + r * 0.18, y, z],
        [x + cos(k) * t, y + r * (0.25 + rand()), z + sin(k) * t],
        tint(j % 3 ? 'e6a544' : '965129', 0.73 + rand() * 0.52),
      );
    }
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
  // Course markers are double-sided from the driver's perspective.
  function banner(x, z, a, j, goal) {
    const base = ground(x, z);
    const p = (u, v) => [x + j * u * cos(a), base + v, z + j * u * sin(a)];
    const outside = (t) => 0.79 + 0.24 * t;
    const color = tint(goal ? '221e2c' : 'ffca25');
    quad(p(-0.046, -0.2), p(0.05, -0.2), p(0.05, 4.75), p(-0.046, 4.75), tint('372831'));
    quad(p(0, 0.63), p(0.79, 1.2), p(outside(1), 4.63), p(0, 4.4), color);
    const face = (u, v) => [
      x + j * u * cos(a) - 0.025 * sin(a),
      base + v,
      z + j * u * sin(a) + 0.025 * cos(a),
    ];
    if (goal) {
      // White squares and an orange lower hem on a dark finish banner.
      for (let v = 0; v < 12; v++) {
        const f = (i, k) => {
          const t = k / 12;
          const r = i / 4;
          return face(r * outside(t), (0.63 + r * 0.57) * (1 - t) + (4.4 + 0.23 * r) * t);
        };
        for (let u = 0; u < 4; u++)
          if ((v + u) % 2 === 0 || v === 0)
            quad(
              f(u, v),
              f(u + 1, v),
              f(u + 1, v + 1),
              f(u, v + 1),
              tint(v === 0 ? 'ffaf20' : 'fff4d8'),
            );
      }
      return;
    }
    for (let t = 0; t < 3; t++) {
      const y = 1.86 + t * 0.78;
      for (const k of [-1, 1])
        quad(
          face(0.15, y),
          face(0.36, y),
          face(0.83, y + 0.34 * k),
          face(0.62, y + 0.34 * k),
          tint('272330'),
        );
    }
    for (let u = 0; u < 4; u++)
      for (let v = 0; v < 2; v++)
        if ((u + v) % 2 === 0) {
          const f = (i, j) => face(0.25 * i, 3.898 + j * 0.247 + i * 0.054);
          quad(f(u, v), f(u + 1, v), f(u + 1, v + 1), f(u, v + 1), tint('251e2b'));
        }
  }
  gates.forEach(([x, , z, a], i) => {
    for (const j of [-1, 1])
      banner(x + j * cos(a) * 5.85, z + j * sin(a) * 5.85, a, j, i === gates.length - 1);
  });
  for (let i = 0; i < route.length; i += 4) {
    const [x, z] = route[i];
    const [xx, zz] = route[(i + 1) % route.length];
    const a = Math.atan2(xx - x, z - zz);
    for (const j of [-1, 1]) {
      const u = x + 6.46 * j * cos(a);
      const v = z + 6.46 * j * sin(a);
      const base = ground(u, v);
      const p = (s, h) => [u + s * cos(a), base + h, v + s * sin(a)];
      // Share the seam so the reflector never competes with the shaft for depth.
      const left = p(-0.08, 0.56);
      const right = p(0.08, 0.56);
      quad(p(-0.08, -0.1), p(0.08, -0.1), right, left, tint('543633'));
      quad(left, right, p(0.08, 0.77), p(-0.08, 0.77), tint('ffdb8d'));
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
  return { data, bounds };
}
