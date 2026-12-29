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

const cylinder = `startshape PIPE
rule PIPE {
 MOVETO {z -1.55}
 LINETO(WALL) {z 3.1}
}
rule WALL { 64*{rz 5.625} VERTEX {x .68 ry 90} CLOSE CAP }`;
const sources = {
  Pipe: cylinder,
  Sphere: 'startshape SPHERE\nrule SPHERE { BALL {} }',
  Torus: torus(0.34, 'RING {}'),
  Vase: vase,
};
function shape(kind, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) {
  return { kind, x, y, z, rx, ry, rz, s };
}
export const examples = {
  'Offset pipes': [shape('Pipe', 0, 0, 0, 0, 90), shape('Pipe', 0.12, 0, 0.37, -90, 0, -12, 0.82)],
  'Two spheres': [shape('Sphere', -0.5), shape('Sphere', 0.5)],
  'Crossed pipes': [shape('Pipe', 0, 0, 0, 0, 90), shape('Pipe', 0, 0, 0, -90)],
  'Sphere and torus': [shape('Torus'), shape('Sphere', 0.11, 0.07, 0.03, 0, 0, 0, 1.04)],
  'Vase and pipe': [shape('Vase', 0, -1), shape('Pipe', 0, 0.02, 0.07, 21, 0, 8, 0.62)],
};
export function source(o) {
  const { kind, x, y, z, rx, ry, rz, s } = o;
  const [header, ...body] = sources[kind].split('\n');
  return `startshape INPUT
rule INPUT { ${header.split(' ')[1]} {x ${x} y ${y} z ${z} rz ${rz} ry ${ry} rx ${rx} s ${s}} }
${body.join('\n')}`;
}
export function geometry(src) {
  const result = compileGeometry(src);
  if (!result.ok) throw Error(result.diagnostics[0].message);
  return result.geometry;
}
