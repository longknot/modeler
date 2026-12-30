import { wheels } from './physics.mjs';
const deg = 180 / Math.PI;
export function patch(s) {
  return {
    X: s.p[0],
    Y: s.p[1],
    Z: s.p[2],
    Orientation: s.q,
    Steer: -deg * s.steer,
    Spin: s.spin * deg,
    ...Object.fromEntries(s.travel.map((v, i) => [`Drop${i}`, v])),
  };
}
const n = (v) => String(+v.toFixed(5));
const xyz = (x, y, z) => `x ${n(x)} y ${n(y)} z ${n(z)}`;
const rgb = (c) =>
  ['R', 'G', 'B']
    .map((k, i) => `${k} ${n(Number.parseInt(c.slice(i * 2, i * 2 + 2), 16) / 255)}`)
    .join(' ');
// Generate cross sections once per size. Each component remains local to its MDG parent.
export function vehicle() {
  const sections = new Map();
  const profile = (w, h) => {
    const key = `${w}-${h}`;
    if (!sections.has(key)) {
      const id = `RECT${sections.size}`;
      const corners = [
        // Outward corner normals keep the wall winding stable under rotation.
        [-1, -1, -135],
        [1, -1, -45],
        [1, 1, 45],
        [-1, 1, 135],
      ];
      sections.set(key, [
        id,
        `rule ${id} { ${corners
          .map(
            ([x, y, angle]) => `VERTEX {x ${n((x * w) / 2)} y ${n((y * h) / 2)} rz ${angle} ry 90}`,
          )
          .join(' ')} CLOSE CAP }`,
      ]);
    }
    return sections.get(key)[0];
  };
  const yellow = 'ffb516';
  const gold = 'de740f';
  const ink = '1c1c25';
  const rubber = '14141d';
  const steel = '656173';
  const silver = 'b7b2aa';
  const glass = '243143';
  const white = 'fff4ce';
  const red = 'f23823';
  const lines = [];
  function box(c, x, y, z, w, h, d, rx = 0, rz = 0) {
    const id = `B${lines.length}`;
    lines.push([
      `${id} { ${xyz(x, y, z)} rx ${n(rx)} rz ${n(rz)} ${rgb(c)} }`,
      `rule ${id} { MOVETO {z ${n(-d / 2)}} LINETO(${profile(w, h)}) {z ${n(d)}} }`,
    ]);
  }
  const body = [];
  function panel(c, a, b, d, e) {
    body.push(...[a, b, d, a, d, e].map((p) => `VERTEX { ${xyz(...p)} ${rgb(c)} }`));
  }
  box(ink, 0, -0.205, 0, 1.76, 0.36, 3.8);
  box(gold, 0, 0.03, 0, 2, 0.4, 4.0);
  box(yellow, 0, 0.2, 0, 2.13, 0.37, 4.07);
  box(yellow, 0, 0.395, -1.34, 2.01, 0.07, 1.35);
  // Trapezoidal glasshouse, outlined pillars and inclined louvres.
  const roof = (x, y, z) => [x * 0.815, y, z];
  const base = (x, y, z) => [x * 0.99, y, z];
  panel(glass, base(-1, 0.38, 1.54), base(1, 0.38, 1.54), roof(1, 1, 0.59), roof(-1, 1, 0.59));
  panel(glass, base(-1, 0.38, -1.14), base(1, 0.38, -1.14), roof(1, 1, -0.48), roof(-1, 1, -0.48));
  box(yellow, 0, 1.02, 0.04, 1.72, 0.095, 1.22);
  box(ink, 0, 0.41, 1.8, 1.96, 0.07, 0.45);
  for (let i = 0; i < 6; i++)
    box(
      i === 0 ? '404153' : ink,
      0,
      0.955 - i * 0.093,
      0.72 + i * 0.142,
      1.52 + i * 0.037,
      0.038,
      0.115,
      7,
    );
  for (const j of [-1, 1]) {
    panel(glass, base(j, 0.38, -1.14), base(j, 0.38, 1.54), roof(j, 1, 0.59), roof(j, 1, -0.48));
    panel(
      yellow,
      [j * 1, 0.38, 1.05],
      [j * 1, 0.38, 1.63],
      [j * 0.83, 1, 0.64],
      [j * 0.83, 1, 0.43],
    );
    panel(
      yellow,
      [j * 1, 0.38, -1.18],
      [j * 1, 0.38, -1.04],
      [j * 0.83, 1, -0.39],
      [j * 0.83, 1, -0.5],
    );
    box(ink, j * 0.91, 0.69, 0.22, 0.07, 0.68, 0.095, 0, j * 15);
    box(ink, j * 1.1, 0.55, -0.74, 0.34, 0.1, 0.085);
    box(yellow, j * 1.235, 0.6, -0.74, 0.23, 0.145, 0.16);
    box(glass, j * 1.235, 0.6, -0.65, 0.18, 0.1, 0.018);
    for (const z of [-1.34, 1.3]) {
      box(ink, j * 0.997, -0.01, z, 0.29, 0.45, 1.15);
      box(yellow, j * 1.039, 0.26, z, 0.29, 0.19, 1.18);
      box(gold, j * 1.039, 0.1, z + 0.51, 0.29, 0.15, 0.25, -35);
      box(gold, j * 1.039, 0.1, z - 0.51, 0.29, 0.15, 0.25, 35);
    }
    box(ink, j * 1.026, -0.128, 0, 0.11, 0.16, 1.44);
    box(white, j * 1.067, 0.14, 0, 0.012, 0.2, 1.37);
    box(red, j * 1.077, 0.06, 0, 0.017, 0.05, 1.37);
    box('b92b20', j * 0.926, -0.31, 1.929, 0.346, 0.34, 0.064, -7);
    box(ink, j * 0.6, 0.447, 1.87, 0.08, 0.28, 0.2);
    box(ink, j * 1.008, 0.592, 1.916, 0.065, 0.22, 0.475, -14);
    box(ink, j * 0.194, 1.073, 0.04, 0.274, 0.018, 1.23);
    box(white, j * 0.372, 1.075, 0.04, 0.032, 0.019, 1.225);
    box(ink, j * 0.194, 0.438, -1.35, 0.274, 0.018, 1.36);
    box(ink, j * 0.765, 0.154, 2.046, 0.58, 0.236, 0.071);
    for (let k = 0; k < 3; k++) {
      box(k === 2 ? 'ffa022' : red, j * (0.58 + 0.18 * k), 0.161, 2.094, 0.139, 0.15, 0.04);
      box(k === 2 ? 'ffeabd' : 'ff7965', j * (0.58 + 0.18 * k), 0.186, 2.12, 0.117, 0.037, 0.01);
    }
    box(ink, j * 0.77, 0.155, -2.047, 0.58, 0.22, 0.057);
    box(white, j * 0.77, 0.155, -2.084, 0.51, 0.135, 0.036);
    box(steel, j * 0.563, -0.28, 2.04, 0.245, 0.144, 0.27);
    box(rubber, j * 0.563, -0.28, 2.185, 0.193, 0.094, 0.035);
    box(red, j * 0.36, -0.311, 2, 0.077, 0.155, 0.075);
  }
  box(ink, 0, 0.573, 1.92, 2.04, 0.08, 0.36, -10);
  box(yellow, 0, 0.612, 2.087, 2.02, 0.047, 0.07);
  box(rubber, 0, 0.14, 2.048, 0.99, 0.252, 0.07);
  box(ink, 0, -0.096, 2.018, 2.17, 0.169, 0.201);
  box(steel, 0, -0.038, 2.124, 1.92, 0.025, 0.02);
  box(white, 0, 0.139, 2.095, 0.394, 0.174, 0.02);
  for (const x of [-0.109, -0.041, 0.09])
    box(ink, x, 0.14, 2.109, 0.021, 0.129, 0.012, 0, x === 0.09 ? -20 : 0);
  for (const y of [0.084, 0.196]) box(ink, -0.075, y, 2.11, 0.087, 0.024, 0.016);
  box(ink, 0.077, 0.196, 2.11, 0.102, 0.024, 0.016);
  box(ink, 0, 1.12, -0.414, 1.32, 0.124, 0.14);
  for (let i = -4; i <= 4; i++) box(white, i * 0.142, 1.12, -0.493, 0.114, 0.071, 0.02);
  box(ink, -0.8, 1.389, 0.42, 0.017, 0.79, 0.016, 8);
  box(red, -0.8, 1.765, 0.473, 0.042, 0.08, 0.037);
  const axle = wheels
    .map(
      ([x, , z], i) =>
        `WHEEL {x ${x} z ${z} y $Drop${i}${i < 2 ? ' ry $Steer' : ''} rx $Spin ry 90}`,
    )
    .join('\n');
  return `startshape SCENE
param live float X = 0 [-320,320]
param live float Y = 0 [-80,80]
param live float Z = 0 [-320,320]
param live quaternion Orientation
param live float Steer = 0 [-45,45]
param live float Spin = 0 [-361,361]
${wheels.map((_, i) => `param live float Drop${i} = -.32 [-.6,0]`).join('\n')}
rule SCENE { RALLY {x $X y $Y z $Z q $Orientation} }
rule RALLY {
 ANCHOR["nose"] {z -2}
 BODY {}
 ${axle}
}
rule BODY {
${lines.map((l) => l[0]).join('\n')}
${body.join('\n')}
}
rule CIRCLE { 20*{rz 18} VERTEX {x .49 ry 90} CLOSE CAP }
rule WHEEL {
 TIRE {${rgb(rubber)}}
 HUB {z -.22 ${rgb(steel)}}
 HUB {z .22 ${rgb(steel)}}
 20*{rz 18} TREAD {x .475 ${rgb('25242b')}}
}
rule TIRE { MOVETO {z -.22} LINETO(CIRCLE) {z .44} }
rule TREAD { MOVETO {z -.23} LINETO(${profile(0.062, 0.098)}) {z .46} }
rule HUB { MOVETO {z -.03 s .57} LINETO(CIRCLE) {z .1} }
${Array.from(sections.values(), (p) => p[1]).join('\n')}
${lines.map((l) => l[1]).join('\n')}`;
}
