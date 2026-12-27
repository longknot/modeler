export function scene(expr, shapes, extra = '') {
  const commands = Object.entries(shapes).map(
    ([name, body]) => `rule ${name} = profile(SHAPE_${name})
rule SHAPE_${name} { ${body} }`,
  );
  return `${`startshape S
rule S { MOVETO {} LINETO(RESULT) {z 1} }
rule RESULT = ${expr}
${commands.join('\n')}
${extra}`.trimEnd()}\n`;
}
export function box(x, y, w, h) {
  return `VERTEX {x ${x} y ${y}} VERTEX {x ${x + w} y ${y}} VERTEX {x ${x + w} y ${y + h}} VERTEX {x ${x} y ${y + h}} CLOSE`;
}
const circle = (x, y, r, n = 48) => `x ${x} y ${y} ${n}*{rz ${360 / n}} VERTEX {x ${r}} CLOSE`;
const loop = (body) => `CONTOUR { ${body} }`;
const nested = 'difference(union(A,B),intersect(C,D))';
const plate = `${box(-3, -2, 6, 4)} CAP`;
const parts = {
  A: `${circle(-0.95, 0.05, 1.9)} CAP`,
  B: circle(0.95, -0.05, 1.9),
  C: circle(-0.24, 0.27, 1.22),
  D: circle(0.24, -0.27, 1.22),
};
function drill(count, flat) {
  const shapes = { A: `${circle(0, 0, 3, 192)} CAP` };
  const names = [];
  for (let i = 0; i < count; i++) {
    const t = (i * 2 * Math.PI) / count + 0.07;
    names.push(`CUT${i}`);
    shapes[`CUT${i}`] = circle(
      (2.3 * Math.cos(t)).toFixed(7),
      (2.3 * Math.sin(t)).toFixed(7),
      0.26,
      32,
    );
  }
  return scene(
    flat
      ? `difference(A,${names.join(',')})`
      : names.reduce((a, b) => `difference(${a},${b})`, 'A'),
    shapes,
  );
}
function grid(n) {
  const bars = (vertical) =>
    Array.from({ length: n }, (_, i) => {
      const x = -1.95 + (i * 4) / n;
      return loop(vertical ? box(x, -2, 1.8 / n, 4) : box(-2, x, 4, 1.8 / n));
    }).join(' ');
  return scene('intersect(intersect(A,B),C)', {
    A: `${bars(true)} CAP`,
    B: bars(false),
    C: circle(0.03, 0.07, 0.63, 64),
  });
}

export const examples = [
  ['Window', scene(nested, parts)],
  [
    'Shared edges',
    scene('difference(union(A,B),C)', {
      A: `${box(-3, -2, 3, 4)} CAP`,
      B: box(0, -2, 3, 4),
      C: box(-1, 0, 2, 2),
    }),
  ],
  ['Point contact', scene('union(A,B)', { A: `${box(-2, -2, 2, 2)} CAP`, B: box(0, 0, 2, 2) })],
  [
    'Odd parity',
    scene('xor(A,B,C)', {
      A: `${circle(-0.85, -0.43, 1.7)} CAP`,
      B: circle(0.85, -0.43, 1.7),
      C: circle(0, 0.84, 1.7),
    }),
  ],
  ['Shared branch', scene('union(difference(U,C),intersect(U,D))', parts, 'rule U = union(A,B)')],
  [
    'Hole and island',
    scene('union(difference(A,B),C)', { A: plate, B: circle(0, 0, 1.61), C: circle(0, 0, 0.73) }),
  ],
  [
    'Empty cap',
    scene('union(intersect(A,B),C)', {
      A: `${box(-2, -1, 2, 2)} CAP`,
      B: box(0, -1, 2, 2),
      C: box(0.35, -0.65, 1.3, 1.3),
    }),
  ],
  [
    'Identical cuts',
    scene('difference(A,xor(B,C))', { A: plate, B: circle(0.1, -0.2, 1), C: circle(0.1, -0.2, 1) }),
  ],
  [
    'Redundant winding',
    scene('intersect(A,B)', {
      A: `${loop(box(-2, -2, 4, 4)) + loop(box(-0.8, -0.8, 1.6, 1.6))} CAP`,
      B: circle(0.23, 0.05, 1.35),
    }),
  ],
  ['Repeated source', scene('xor(A,A)', { A: plate })],
  ['Nested drills', drill(12, false)],
  ['Variadic drills', drill(12, true)],
  ['Masked grid', grid(9)],
  [
    'Dense lens',
    scene('intersect(A,B)', {
      A: `${circle(-0.52, 0, 1.8, 512)} CAP`,
      B: circle(0.52, 0.11, 1.8, 512),
    }),
  ],
  [
    'Early rejection',
    scene('intersect(A,B,C)', {
      A: `${circle(-2, 0, 0.75, 192)} CAP`,
      B: circle(2, 0, 0.75, 192),
      C: circle(0, 0, 2, 256),
    }),
  ],
  [
    'Covered circles',
    scene('union(A,intersect(B,C))', {
      A: `${box(-3, -3, 6, 6)} CAP`,
      B: circle(-0.5, 0, 1.7, 128),
      C: circle(0.5, 0.2, 1.7, 128),
    }),
  ],
];
export const trace = () => ({ stages: [], edges: [], pairs: 0 });
