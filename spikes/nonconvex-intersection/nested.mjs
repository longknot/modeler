import { asOperand, operand, partition } from './intersect.mjs';

export function block(x, y, z, w, h, d, color = '1 .35 .08') {
  return `startshape BOX
rule BOX {
  MATERIAL { basecolor ${color} metallicity .25 glossiness .52 }
  MOVETO {x ${x} y ${y} z ${z}}
  LINETO(FACE) {z ${d}}
}
rule FACE {
  VERTEX {}
  VERTEX {y ${h}}
  VERTEX {x ${w} y ${h}}
  VERTEX {x ${w}}
  CLOSE CAP
}`;
}

const cube = (r, color) => operand(block(-r, -r, -r, 2 * r, 2 * r, 2 * r, color));

// Keep the positive Y half. The front plane cuts every layer at its centre.
export function nestedCases(indexed = true) {
  const section = operand(block(-6, 0, -8, 14, 9, 16, '.93 .66 .25'));
  let current = cube(3, '.045 .62 .54');
  return [
    ['hollow', 'Sealed cavity', 'difference', cube(2, '1 .28 .06')],
    ['island', 'Solid inside the cavity', 'union', cube(1, '.08 .43 .93')],
    ['nested', 'Hollow inner solid', 'difference', cube(0.5, '.78 .16 .52')],
  ].map(([id, title, op, other]) => {
    const full = partition(current, other, { indexed }).select(op);
    current = asOperand(full);
    const half = partition(current, section, { indexed }).select('intersect');
    return { id, title, op, full, half };
  });
}
