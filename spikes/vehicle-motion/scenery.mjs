import { compileGeometry } from '../../dist/modeler.es.js';
import { ground } from './physics.mjs';

function compile(source) {
  const result = compileGeometry(source);
  if (!result.ok) throw Error(result.diagnostics[0].message);
  return result.geometry;
}

function rgb(hex, strength = 1) {
  const channel = (i) => (Number.parseInt(hex.slice(i, i + 2), 16) / 255) * strength;
  return `R ${channel(0)} G ${channel(2)} B ${channel(4)}`;
}

// Work in stalk radii after MOVETO. The terminal frame also places the crown.
const stalk = (name, radius, height) => `rule ${name} {
  MOVETO { s ${radius} }
  LINETO(RIBS) { y ${height / radius} }
  CROWN {}
}`;

export const cactusSource = `startshape CACTUS
rule CACTUS {
  TRUNK { v 1 }
  LEFT { x -.173 y .45 }
  ELBOW { y .45 ry 180 }
  RIGHT { x .173 y .31 }
  ELBOW { y .31 }
}
${stalk('TRUNK', 0.058, 1)}
${stalk('LEFT', 0.041, 0.34)}
${stalk('RIGHT', 0.041, 0.32)}
rule RIBS {
  VERTEX { x 1 ry -90 ${rgb('597454')} }
  VERTEX { ry -60 x 1 ry -90 ${rgb('385b4c')} }
  VERTEX { ry -120 x 1 ry -90 ${rgb('254944')} }
  VERTEX { ry -180 x 1 ry -90 ${rgb('42715c')} }
  VERTEX { ry -240 x 1 ry -90 ${rgb('719555')} }
  VERTEX { ry -300 x 1 ry -90 ${rgb('9da858')} }
  CLOSE
}
rule CROWN {
  6*{ry -60} TIP { ry 60 ${rgb('8c9951')} }
}
rule TIP {
  VERTEX { x 1 } VERTEX { ry -60 x 1 } VERTEX { y .7 }
}
rule ELBOW {
  LOWER { ${rgb('395949')} }
  UPPER { ${rgb('839354')} }
}
rule LOWER {
  VERTEX { y -.07 } VERTEX { x .173 y -.03 } VERTEX { x .173 y .06 }
  VERTEX { y -.07 } VERTEX { x .173 y .06 } VERTEX { y .03 }
}
rule UPPER {
  VERTEX { y .03 } VERTEX { x .173 y .06 } VERTEX { x .173 y .085 }
  VERTEX { y .03 } VERTEX { x .173 y .085 } VERTEX { y .06 }
}`;

export function cactusModel() {
  const { positions: p, colors, weights } = compile(cactusSource);
  // Both triangles of a rib start at its first profile point. Use that
  // color for flat shading. The trunk carries V=1, including its crown.
  return (tri, x, y, z, h) => {
    const place = (i) => [x + h * p[i], y + h * p[i + 1], z + h * p[i + 2]];
    for (let i = 0; i < p.length; i += 12)
      tri(place(i), place(i + 4), place(i + 8), colors.subarray(i, i + 3), weights[i + 1] === 1);
  };
}

// Turn an open meridian around Y. Each strip advances one sector in U.
// The lid is a fan from vertex zero so its diagonal choices survive warping.
function rockSource(mesa, count) {
  const half = 180 / count;
  const chord = 2 * Math.sin(Math.PI / count);
  const topRadius = mesa ? 0.51 : 0.34;
  const rim = (i) => `VERTEX { ry ${-2 * half * i} x 1 u ${i} }`;
  const fan = Array.from({ length: count - 2 }, (_, i) => [0, i + 1, i + 2].map(rim).join(' '));
  const layers = mesa
    ? `
  VERTEX { x 1.48 y -.52 ry -90 }
  VERTEX { x 1.13 y .16 ry -90 ${rgb('b95235')} }
  VERTEX { x .88 y .26 ry -90 ${rgb('ce633a')} }
  VERTEX { x .87 y .29 ry -90 ${rgb('ff9c5e')} }
  VERTEX { x .83 y .32 ry -90 ${rgb('e77e46')} }
  VERTEX { x .74 y .56 ry -90 ${rgb('c65937')} }
  VERTEX { x .69 y .63 ry -90 ${rgb('ee8550')} }
  VERTEX { x .68 y .66 ry -90 ${rgb('ffad6e')} }
  VERTEX { x .67 y .69 ry -90 ${rgb('c85d44')} }
  VERTEX { x .72 y .73 ry -90 ${rgb('a94738')} }
  VERTEX { x .68 y .91 ry -90 ${rgb('d56743')} }
  VERTEX { x .61 y .99 ry -90 ${rgb('ed8b52')} }`
    : `
  VERTEX { x 1 y -.62 ry -90 }
  VERTEX { x 1 y .35 ry -90 ${rgb('914633')} }
  VERTEX { x .61 y .84 ry -90 ${rgb('bb6240')} }`;
  return `startshape ROCK
rule ROCK {
  SHELL {}
  LID { y 1 s ${topRadius} v 1 ${rgb(mesa ? 'ffa76a' : 'df8551')} }
}
rule SHELL {
  MOVETO { x 1 }
  ${count}*{} LINETO(LAYERS) { ry ${-half} z ${chord} ry ${-half} u 1 }
}
rule LAYERS {
  x -1${layers}
  VERTEX { x ${topRadius} y 1 ry -90 ${rgb(mesa ? 'ffbf74' : 'e48a59')} }
}
rule LID {
  ${fan.join('\n  ')}
}`;
}

export function rockModel(mesa) {
  const count = mesa ? 12 : 6;
  const { positions: p, colors, weights } = compile(rockSource(mesa, count));
  // Weld the lathe seam and top fan before applying the seeded deformation.
  const sites = [];
  const ids = new Map();
  function site(i) {
    const sector = weights[i] % count;
    const height = p[i + 1];
    const key = `${sector}:${height}`;
    if (!ids.has(key)) {
      ids.set(key, sites.length);
      sites.push({ sector, height, radius: Math.hypot(p[i], p[i + 2]) });
    }
    return ids.get(key);
  }
  const faces = [];
  for (let i = 0; i < p.length; i += 12) {
    faces.push({
      a: site(i),
      b: site(i + 4),
      c: site(i + 8),
      color: colors.subarray(i + 8, i + 11),
      lid: weights[i + 1] === 1,
    });
  }
  // LINETO emits a whole vertical strip at a time. Restore layer-major
  // order so exactly one random shade per side quad advances the course RNG.
  faces.sort((a, b) => sites[a.a].height - sites[b.a].height);
  return (tri, x, y, z, w, h, solid, rand) => {
    const shape = Array.from({ length: count }, (_, i) => {
      const angle = (2 * Math.PI * (i + rand() * 0.32)) / count;
      const r = 0.82 + rand() * 0.28;
      return [
        Math.cos(angle) * r,
        (rand() - 0.5) * (mesa ? 0.045 : 0.26),
        Math.sin(angle) * r * (mesa ? 0.76 : 0.93),
      ];
    });
    const points = sites.map(({ sector, height, radius }) => {
      const [dx, dy, dz] = shape[sector];
      return [x + dx * radius * w, y + (height + dy) * h, z + dz * radius * w];
    });
    let shade = 1;
    for (let i = 0; i < faces.length; i++) {
      const { a, b, c, color, lid } = faces[i];
      if (lid) shade = 1;
      else if (i % 2 === 0) {
        const dx = points[b][0] - points[a][0];
        const dz = points[b][2] - points[a][2];
        const sun = (dz * 0.75 + dx * 0.7) / Math.hypot(dx, dz);
        shade = 0.73 + 0.38 * sun + 0.13 * rand();
      }
      tri(
        points[a],
        points[b],
        points[c],
        [color[0] * shade, color[1] * shade, color[2] * shade],
        solid,
      );
    }
  };
}

// Keep local dimensions in integer millimetres until placement. In particular,
// both sides of the reflector seam must round only once in world space.
const panel = (a, b, c, d) =>
  [a, b, c, a, c, d].map(([x, y, z = 0]) => `VERTEX { x ${x} y ${y} z ${z} }`).join(' ');

function flatModel(source, fit = (x, y, z) => [x, y, z]) {
  const { positions: p, colors, weights } = compile(source);
  const point = (i) => fit(p[i], p[i + 1], p[i + 2], weights[i + 1]).map((n) => n / 1000);
  const faces = [];
  for (let i = 0; i < p.length; i += 12)
    faces.push({ a: point(i), b: point(i + 4), c: point(i + 8), color: colors.subarray(i, i + 3) });
  return faces;
}

const postSource = `startshape POST
rule POST {
  SHAFT { ${rgb('543633')} }
  REFLECTOR { ${rgb('ffdb8d')} }
}
rule SHAFT { ${panel([-80, -100], [80, -100], [80, 560], [-80, 560])} }
rule REFLECTOR { ${panel([-80, 560], [80, 560], [80, 770], [-80, 770])} }`;

const cloth = [
  [0, 630],
  [790, 1200],
  [1030, 4630],
  [0, 4400],
];
const finishPattern = `
rule CHECKS {
  HEM { ${rgb('ffaf20')} }
  ROW { x 1 y 1 ${rgb('fff4d8')} }
  5*{y 2} PAIR { ${rgb('fff4d8')} }
}
rule HEM { 3/4*[x 4] SQUARE {} }
rule PAIR { ROW {} ROW { x 1 y 1 } }
rule ROW { SQUARE {} SQUARE { x 2 } }
rule SQUARE { ${panel([0, 0], [1, 0], [1, 1], [0, 1])} }`;
const checkpointPattern = `
rule ARROWS { 2/3*[y 2340] CHEVRON { y 1860 ${rgb('272330')} } }
rule CHEVRON {
  ${panel([150, 0], [360, 0], [830, -340], [620, -340])}
  ${panel([150, 0], [360, 0], [830, 340], [620, 340])}
}
rule TRIM { 1/2*[x 1000 y 216] PAIR { ${rgb('251e2b')} } }
rule PAIR { CHECK {} CHECK { x 250 y 301 } }
rule CHECK { ${panel([0, 0], [250, 54], [250, 301], [0, 247])} }`;

const flagSource = (finish) => `startshape FLAG
rule FLAG {
  POLE { ${rgb('372831')} }
  CLOTH { ${rgb(finish ? '221e2c' : 'ffca25')} }
  ${finish ? 'CHECKS { z 25 v 1 }' : 'ARROWS { z 25 } TRIM { y 3898 z 25 }'}
}
rule POLE { ${panel([-46, -200], [50, -200], [50, 4750], [-46, 4750])} }
rule CLOTH { ${panel(...cloth)} }
${finish ? finishPattern : checkpointPattern}`;

// Fit the finish pattern (V=1) to the four cloth corners once. Each row
// widens towards the top and the lower hem slopes more than the upper edge.
function fitChecks(x, y, z, pattern) {
  if (!pattern) return [x, y, z];
  const u = x / 4;
  const v = y / 12;
  const [a, b, c, d] = cloth;
  const coord = (i) => (1 - v) * ((1 - u) * a[i] + u * b[i]) + v * ((1 - u) * d[i] + u * c[i]);
  return [coord(0), coord(1), z];
}

function markerModel(source, fit) {
  const faces = flatModel(source, fit);
  return (tri, x, z, angle, mirror = 1) => {
    const base = ground(x, z);
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const at = ([u, v, depth]) => [
      x + mirror * u * c - depth * s,
      base + v,
      z + mirror * u * s + depth * c,
    ];
    for (const { a, b, c: corner, color } of faces) tri(at(a), at(b), at(corner), color);
  };
}

export function courseMarkers() {
  return {
    post: markerModel(postSource),
    checkpoint: markerModel(flagSource(false)),
    finish: markerModel(flagSource(true), fitChecks),
  };
}

const grassSource = `startshape TUFT
rule TUFT { 2*{} GROUP {} DARK {} GOLDEN {} }
rule GROUP { DARK {} GOLDEN {} GOLDEN {} }
rule DARK { BLADE { ${rgb('965129')} } }
rule GOLDEN { BLADE { ${rgb('e6a544')} } }
rule BLADE {
  VERTEX { x -180 } VERTEX { x 180 } VERTEX { x 480 y 250 }
}`;

export function grassModel() {
  const blades = flatModel(grassSource);
  // Recover the authored 8-bit palette before applying each blade's tint.
  // This keeps the final packing step as the only Float32 color rounding.
  for (const blade of blades)
    blade.color = Array.from(blade.color, (channel) => Math.round(channel * 255) / 255);
  return (tri, x, y, z, r, rand) => {
    const root = ([u, v, w]) => [x + r * u, y + r * v, z + r * w];
    for (const { a, b, c, color } of blades) {
      const angle = rand() * 2 * Math.PI;
      const reach = r * (c[0] + rand() * 0.7);
      const tip = [
        x + Math.cos(angle) * reach,
        y + r * (c[1] + rand()),
        z + Math.sin(angle) * reach,
      ];
      const shade = 0.73 + rand() * 0.52;
      tri(root(a), root(b), tip, [color[0] * shade, color[1] * shade, color[2] * shade]);
    }
  };
}

const shortShadow = `startshape SHADOW
rule SHADOW { BASE { y 27 ${rgb('954935', 0.93)} } }
rule BASE { ${panel([-1000, 0, -1000], [1000, 0, -1000], [350, 0, 1000], [-1650, 0, 1000])} }`;
const longShadow = `startshape SHADOW
rule SHADOW { 5/6*[x -528 z 960] STRIP { y 41 ${rgb('934633')} } }
rule STRIP { ${panel([-62, 0], [62, 0], [-26, 0, 160], [-150, 0, 160])} }`;

export function shadowModel(long) {
  const faces = flatModel(long ? longShadow : shortShadow);
  return (tri, x, z, width, depth) => {
    const at = ([u, lift, v]) => {
      const px = x + width * u;
      const pz = z + depth * v;
      return [px, ground(px, pz) + lift, pz];
    };
    for (const { a, b, c, color } of faces) tri(at(a), at(b), at(c), color);
  };
}
