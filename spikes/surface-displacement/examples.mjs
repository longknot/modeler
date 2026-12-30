import { compileGeometry } from '../../dist/modeler.es.js';
import { grid } from './height.mjs';
import { normals } from './surface.mjs';
const tau = 2 * Math.PI;
const clamp = (t) => Math.max(0, Math.min(1, t));
const sq = (x) => x * x;
const bell = (x) => Math.exp(-sq(x));
const { sin, cos } = Math;

// These particular MDG charts are smooth and one-to-one except at known
// seams. Do not weld arbitrary coincident positions on unrelated surfaces.
function indexMDG(source, chart) {
  const result = compileGeometry(`startshape MAIN\n${source}`);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const { positions, weights, normals: sourceNormals } = result.geometry;
  const p = [];
  const n = [];
  const uv = [];
  const faces = [];
  const seen = new Map();
  for (let i = 0; i < positions.length; i += 4) {
    const u = weights[i] % 1;
    const v = weights[i + 1];
    const key = chart === 'sphere' && (v === 1 || v === 0) ? `pole${v}` : `${u},${v}`;
    if (!seen.has(key)) {
      seen.set(key, p.length);
      p.push(Array.from(positions.subarray(i, i + 3)));
      n.push(Array.from(sourceNormals.subarray((3 * i) / 4, (3 * i) / 4 + 3)));
      uv.push([u, v]);
    }
    faces.push(seen.get(key));
  }
  return { p, uv, faces, n, chart };
}
function lathe(profile) {
  const step = 2 * sin(Math.PI / 32);
  return indexMDG(
    `rule MAIN {
 MOVETO {x 1}
 32*{} LINETO(SIDE) {ry -5.625 z ${step} ry -5.625 u .03125}
}
rule SIDE {
 ${profile
   .map(([r, y], i) => {
     // The tangent to the meridian determines the outward authored normal.
     const a = profile[Math.max(0, i - 1)];
     const b = profile[Math.min(profile.length - 1, i + 1)];
     const angle = (Math.atan2(a[0] - b[0], b[1] - a[1]) * 360) / tau;
     return `VERTEX {x ${r - 1} y ${y} v ${i / (profile.length - 1)} rz ${angle} ry 90}`;
   })
   .join('\n ')}
}`,
    'wrap',
  );
}
function plane() {
  const p = [];
  const uv = [];
  const faces = [];
  for (let j = 0; j <= 16; j++)
    for (let i = 0; i <= 16; i++) {
      const a = p.length;
      p.push([i / 8 - 1, 0, j / 8 - 1]);
      uv.push([i / 16, 1 - j / 16]);
      if (i && j) faces.push(a - 18, a - 1, a, a - 18, a, a - 17);
    }
  return { p, uv, faces, n: normals(p, faces) };
}
function terrain(u, v) {
  const x = 2 * u - 1;
  const z = 2 * v - 1;
  const r = Math.hypot(x + 0.1 * sin(6 * z), z * 1.13 + 0.08 * sin(4 * x));
  const ridge = x + 0.2 * sin(5 * z) + 0.27 * z;
  const detail = sin(14 * x + 8 * z) * cos(16 * z - 3 * x) + 0.45 * sin(27 * x + 13 * z);
  return clamp(
    (1 - r) * (0.7 + 0.4 * bell(4 * ridge) + 0.16 * detail) - 0.12 * bell(16 * (ridge - 0.17)),
  );
}
// Spherical caps in direction space keep craters round across the seam.
function direction(u, v) {
  const phi = tau * (u - 0.5);
  const r = sin(Math.PI * v);
  return [sin(phi) * r, -cos(Math.PI * v), cos(phi) * r];
}
function lunar() {
  const craters = [];
  for (let i = 0; i < 95; i++) {
    const center = direction(
      (0.55 + i * 0.61803398875) % 1,
      Math.acos(1 - (2 * (i + 0.5)) / 95) / Math.PI,
    );
    craters.push([...center, 0.05 + 0.18 * sq(cos(i * 21.31))]);
  }
  return grid(
    192,
    97,
    (u, v) => {
      const [x, y, z] = direction(u, v);
      let h =
        0.53 +
        0.035 * sin(19 * x + 9 * y) * cos(13 * z - 7 * x) +
        0.023 * sin(43 * y + 21 * z) * cos(37 * x - 34 * y);
      for (const [a, b, c, r] of craters) {
        const d = Math.hypot(x - a, y - b, z - c) / r;
        if (d < 1.6) h += Math.sqrt(4 * r) * (0.31 * bell((d - 1) * 5) - 0.49 * bell(d * 1.32));
      }
      return clamp(h);
    },
    true,
  );
}
function ornament(u, v) {
  const t = tau * u;
  const band = (y) => bell((v - y) * 105);
  const rings = band(0.127) + band(0.158) + band(0.495) + band(0.529);
  const vine = cos(6 * t);
  const motif = band(0.311 + 0.084 * vine) + band(0.311 - 0.084 * vine);
  const beads = bell(3 * sin(6 * t)) * bell((v - 0.311) * 42);
  const flutes = cos(20 * t) * bell((v - 0.46) * 27);
  return clamp(0.5 + 0.32 * rings - 0.36 * motif + 0.32 * beads + 0.12 * flutes);
}
export function examples() {
  const make = (name, base, image, mode, amplitude, midpoint, subdivision, color, camera) => ({
    name,
    base,
    image,
    mode,
    color,
    camera,
    material: {
      displacement: `${name}Height`,
      amplitude,
      midpoint,
      subdivision,
      interpolation: 'spline',
    },
  });
  return {
    island: make(
      'Island',
      plane(),
      grid(33, 33, terrain),
      'linear',
      0.78,
      0,
      3,
      [0.28, 0.65, 0.51],
      [1.99, 1.88, 2.82],
    ),
    moon: make(
      'Moon',
      indexMDG('rule MAIN { MATERIAL { texture "UV" } BALL }', 'sphere'),
      lunar(),
      'sphere',
      0.105,
      0.5,
      3,
      [0.75, 0.78, 0.85],
      [0.9, 0.55, 3.52],
    ),
    vase: make(
      'Vase',
      lathe([
        [0.39, -1],
        [0.47, -0.96],
        [0.46, -0.88],
        [0.53, -0.79],
        [0.67, -0.64],
        [0.79, -0.47],
        [0.85, -0.26],
        [0.86, -0.05],
        [0.81, 0.16],
        [0.7, 0.34],
        [0.54, 0.5],
        [0.4, 0.62],
        [0.34, 0.74],
        [0.33, 0.84],
        [0.39, 0.94],
        [0.43, 0.98],
        [0.42, 1.03],
        [0.36, 1.04],
        [0.28, 0.96],
        [0.26, 0.79],
        [0.34, 0.58],
        [0.62, 0.28],
        [0.77, -0.06],
        [0.72, -0.44],
        [0.36, -0.87],
      ]),
      grid(192, 193, ornament, true),
      'pn',
      0.094,
      0.5,
      3,
      [0.085, 0.46, 0.44],
      [1, 1.84, 3.56],
    ),
    tube: make(
      'Tube',
      lathe(Array.from({ length: 13 }, (_, i) => [0.65, i / 6 - 1])),
      grid(
        128,
        97,
        (u, v) => 0.5 + 0.45 * cos(tau * (10 * u + 2 * v)) * sin(Math.PI * v) ** 2,
        true,
      ),
      'pn',
      0.16,
      0.5,
      3,
      [0.87, 0.43, 0.16],
      [1, 1.89, 3.6],
    ),
  };
}
export function scene(example, studio = false) {
  const [x, y, z] = example.camera;
  const [r, g, b] = example.color;
  return `startshape MAIN
duration 2
camerarule CAMERA
cameratarget TARGET
rule CAMERA spline {
 FRAME(0) { x ${x} y ${y} z ${z} }
 FRAME(2) { x ${-x} y ${y} z ${z} }
}
rule TARGET { FRAME { y ${example.name === 'Island' ? 0.21 : 0} } }
rule MAIN { ${studio ? `MATERIAL {basecolor ${r} ${g} ${b}}` : ''} MESH("Relief") { R ${r} G ${g} B ${b} } }`;
}
