import { compileGeometry } from '../../src/api/modeler.ts';
import { createMulberry32 } from '../../src/api/rng.ts';
import { evaluate } from '../../src/evaluator/index.ts';
import { lowerProgram, parse } from '../../src/language/index.ts';
import { unit } from './planar.mjs';

const disk = '96*{rz 3.75} VERTEX {x 1 ry 90} CLOSE';
const shapes = {
  Circle: disk,
  Rectangle:
    'VERTEX {x -1 y -.65} VERTEX {x 1 y -.65} VERTEX {x 1 y .65} VERTEX {x -1 y .65} CLOSE',
  Star: '6*{rz 60} { VERTEX {x 1.15} VERTEX {rz 30 x .56} } CLOSE',
  Ring: `CONTOUR { ${disk} } CONTOUR { 96*{rz -3.75} VERTEX {x .58 ry 90} CLOSE }`,
  'Bézier leaf': `VERTEX {x -1.2}
 BEZIERTO(-.55,-.9, .7,-.85, 1.2,0, 40)
 BEZIERTO(.25,.55, -.62,1.15, -1.2,0, 40) CLOSE`,
};
export function profiles() {
  return Object.fromEntries(
    Object.entries(shapes).map(([name, body]) => {
      const src = `startshape MAIN
rule MAIN { MOVETO {} LINETO(SECTION) {z 1} }
rule SECTION { ${body} }`;
      const parsed = parse(src);
      const ir = lowerProgram(parsed.ast, src);
      if (!ir.document) throw Error(JSON.stringify([...parsed.diagnostics, ...ir.diagnostics]));
      const result = evaluate(ir.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
      if (!result.stream) throw Error(JSON.stringify(result.diagnostics));
      const section = result.stream.lineProfiles.SECTION;
      return [
        name,
        (section.contours ?? [section]).map((r) => r.points.map((p) => p.position.slice(0, 2))),
      ];
    }),
  );
}
const fmt = (x) => Number(x.toFixed(10)).toString();
const angle = ([x, y]) => fmt((Math.atan2(y, x) * 180) / Math.PI);
const pose = (p, dir) => `x ${fmt(p[0])} y ${fmt(p[1])} rz ${angle(dir)}`;
function vertex(r, i) {
  const p = r[i];
  const a = r[(i + r.length - 1) % r.length];
  const b = r[(i + 1) % r.length];
  const v = unit([p[0] - a[0], p[1] - a[1]]);
  const w = unit([b[0] - p[0], b[1] - p[1]]);
  return `    VERTEX {${pose(p, [v[1] + w[1], -v[0] - w[0]])} ry 90}`;
}
function track(name, frames) {
  return `rule ${name} {\n${frames.map(({ p, tangent }) => `  SITE {${pose(p, tangent)}}`).join('\n')}\n}`;
}
// Export only ordinary MDG. The tracks are lists of independent placements.
// Contour connectivity lives in SECTION, never in the marker tracks.
export function source(result, depth, sites = [], radius = 0.035, contacts = false) {
  if (!result.loops.length) throw Error('No filled region');
  const points = result.loops.flat();
  const bounds = [0, 1].map((i) => [
    Math.min(...points.map((p) => p[i])),
    Math.max(...points.map((p) => p[i])),
  ]);
  const [[x0, x1], [y0, y1]] = bounds;
  const extent = Math.max(x1 - x0, y1 - y0, depth);
  const cx = (x0 + x1) / 2;
  const cy = (y0 + y1) / 2;
  const markers = sites.length ? ' PEARLS {R 1 G .62 B .18}' : '';
  return `// Profile intersection experiment. Baked contours and independent placements.
startshape SCENE
camerarule CAMERA
cameratarget TARGET
rule CAMERA { FRAME {x ${fmt(cx + extent)} y ${fmt(cy - extent)} z ${fmt(depth / 2 + extent * 2.15)}} }
rule TARGET { FRAME {x ${fmt(cx)} y ${fmt(cy)} z ${fmt(depth / 2)}} }
rule SCENE { SOLID {R .12 G .64 B .59}${markers} }
rule SOLID { MOVETO {} LINETO(SECTION) {z ${fmt(depth)}} }
rule SECTION {
${result.loops.map((r) => `  CONTOUR {\n${r.map((_, i) => vertex(r, i)).join('\n')}\n    CLOSE\n  }`).join('\n')}
  CAP
}
rule SITE { FRAME {} }
${sites.length ? `rule PEARLS * ${contacts ? 'CONTACTS' : 'SITES'} { BALL {z ${fmt(depth)} s ${fmt(radius)}} }\n${contacts ? '' : track('SITES', sites)}` : ''}
${result.hits.length ? track('CONTACTS', result.hits) : ''}
`;
}
export function extrude(mdg) {
  const r = compileGeometry(mdg);
  if (!r.ok) throw Error(r.diagnostics.map((d) => d.message).join(' '));
  return r.geometry.positions;
}
export function operand(shape, x, y = 0, angle = 0, scale = 1) {
  return { shape, x, y, angle, scale };
}
export const examples = {
  'Two circles': [operand('Circle', -0.5), operand('Circle', 0.5)],
  'Split ring': [operand('Ring', 0), operand('Rectangle', 0, 0, 20, 0.78)],
  'Leaf cut': [
    operand('Bézier leaf', -0.18, 0, 25),
    operand('Circle', 0.65, 0, 0, 0.81),
    'difference',
  ],
  'Star union': [operand('Star', -0.46), operand('Star', 0.46, 0, 30), 'union'],
  'Offset hole': [operand('Circle', 0), operand('Circle', 0.24, 0, 0, 0.5), 'difference'],
  'Tangent circles': [operand('Circle', -1), operand('Circle', 1)],
  'Shared edge': [operand('Rectangle', -1), operand('Rectangle', 1), 'union'],
  'Coincident rings': [operand('Ring', 0), operand('Ring', 0)],
};
