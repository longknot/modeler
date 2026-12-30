import { compileGeometry } from '../../dist/modeler.es.js';

function compile(source) {
  const result = compileGeometry(source);
  if (!result.ok) throw Error(result.diagnostics[0].message);
  return result.geometry;
}

function rgb(hex) {
  const channel = (i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255;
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
