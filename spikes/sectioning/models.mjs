import { compileGeometry } from '../../src/api/modeler.ts';

// Adapted from the playground's lathe-vase.mdg. Omit the separate display disc.
const vase = `startshape VASE
param float Belly = .86 [.68,1.02]
param float Neck = .34 [.22,.48]
rule VASE {
 MOVETO {x 1}
 96*{} LINETO(MERIDIAN) {ry -1.875 z .06543816564355227 ry -1.875}
}
rule MERIDIAN {
 x -1
 VERTEX {rx 90}
 VERTEX {x .34}
 BEZIERTO(.43,0, .39,.09, .50,.20, 6)
 BEZIERTO(.65,.35, $Belly,.48, $Belly,.83)
 BEZIERTO($Belly,1.30, $Neck,1.49, $Neck,1.82, 20)
 RIM {x $Neck}
 INSIDE {x -.08}
 VERTEX {y .16 rx -90}
}
rule RIM {
 BEZIERTO(0,1.94, .10,2.02, .10,2.06, 8)
 BEZIERTO(.10,2.113, .02,2.113, .02,2.06, 8)
 BEZIERTO(.02,2.02, -.08,1.94, -.08,1.82, 8)
}
rule INSIDE {
 BEZIERTO($Neck,1.49, $Belly,1.30, $Belly,.83, 20)
 BEZIERTO($Belly,.48, .65,.35, .50,.20)
 BEZIERTO(.46,.16, .43,.16, .40,.16, 4)
}`;
const torus = (r, body) => `startshape MAIN
rule MAIN { ${body} }
rule RING {
 MOVETO {x 1}
 96*{} LINETO(ROUND) {ry -1.875 z .06543816564355227 ry -1.875}
}
rule ROUND { 40*{rz 9} VERTEX {x ${r} ry 90} CLOSE }`;

export const fmt = (x) => Number(x.toFixed(9)).toString();
function terrain() {
  const N = 32;
  const hill = (x, z) => Math.exp(-x * x - z * z);
  const row = (i, j) => {
    const x = (i / N) * 2.8 - 1.4;
    const z = (j / N) * 2.8 - 1.4;
    const h =
      hill((x + 0.48) * 1.95, (z + 0.12) * 1.54) +
      0.82 * hill((x - 0.59) * 2.1, (z - 0.23) * 2.4) +
      0.38 * hill(x * 2.2, (z + 0.66) * 2.8) +
      0.035 * Math.sin(x * 9) * Math.cos(z * 7);
    return [x, h, z];
  };
  const base = ([x, , z]) => [x, -0.18, z];
  const lines = ['startshape HILLS', 'rule HILLS {'];
  function quad(a, b, c, d) {
    for (const [x, y, z] of [a, b, c, a, c, d])
      lines.push(` VERTEX {x ${fmt(x)} y ${fmt(y)} z ${fmt(z)}}`);
  }
  for (let i = 0; i < N; i++)
    for (let j = 0; j < N; j++) {
      const a = row(i, j);
      const b = row(i, j + 1);
      const c = row(i + 1, j + 1);
      const d = row(i + 1, j);
      quad(a, b, c, d);
      quad(...[d, c, b, a].map(base));
      for (const [p, q, side] of [
        [a, b, i === 0],
        [b, c, j === N - 1],
        [c, d, i === N - 1],
        [d, a, j === 0],
      ])
        if (side) quad(q, p, base(p), base(q));
    }
  return `${lines.join('\n')}\n}`;
}
// A closed deck and a Bézier keel swept through a sequence of tapered stations.
const hull = `startshape SHIP
rule HULL {
 VERTEX {x -.74}
 BEZIERTO(-.68,-.46, -.24,-.56, 0,-.66, 20)
 BEZIERTO(.24,-.56, .68,-.46, .74,0, 20)
 CLOSE CAP
}
rule SHIP {
 MOVETO {z -2 s .14}
${Array.from({ length: 32 }, (_, i) => {
  const width = (t) =>
    0.14 + 0.86 * Math.sin((Math.PI * t) / 32) * (0.95 + 0.22 * Math.cos((Math.PI * t) / 32));
  return ` LINETO(HULL) {z ${fmt(0.125 / width(i))} s ${fmt(width(i + 1) / width(i))}}`;
}).join('\n')}
}`;
export const models = {
  Torus: { source: () => torus(0.34, 'RING {}'), tilt: 32, yaw: 15, offset: 0.12 },
  Sphere: { source: () => 'startshape MAIN\nrule MAIN { BALL {} }', tilt: 0, yaw: 0, offset: 0 },
  'Lathe vase': { source: () => vase, tilt: 0, yaw: 0, offset: -0.18 },
  'Linked rings': {
    source: () => torus(0.2, 'RING {x -.5} RING {x .5 rx 90}'),
    tilt: 23,
    yaw: 30,
    offset: 0,
  },
  Terrain: { source: terrain, tilt: 0, yaw: 0, offset: 0.26 },
  'Ship hull': { source: () => hull, tilt: 90, yaw: 0, offset: 0 },
};
export function compile(src) {
  const result = compileGeometry(src);
  if (!result.ok) throw Error(result.diagnostics[0].message);
  if (!result.geometry.positions.length) throw Error('Empty mesh');
  return result.geometry.positions;
}
