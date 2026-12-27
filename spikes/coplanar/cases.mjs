import { block } from '../nonconvex-intersection/nested.mjs';

export const plate = block(-2, -2, 0, 4, 4, 2, '.045 .62 .54');
export const cylinder = (depth, rim = '24*{rz 15} VERTEX {x .875}') => `startshape TOOL
rule TOOL {
  MATERIAL {basecolor 1 .31 .065 metallicity .32 glossiness .52}
  MOVETO {x .25 y .125 z 2}
  LINETO(RIM) {z -${depth}}
}
rule RIM {
  ${rim}
  CLOSE CAP
}`;

// Rotate the profile start by one vertex to change the cap diagonals.
export function alternate(source) {
  return source.replace('  VERTEX {}\n', '').replace('  CLOSE CAP', '  VERTEX {}\n  CLOSE CAP');
}

export const examples = [
  ['same', 'Identical boxes', block(-2, -2, 0, 4, 4, 2), 32],
  ['flipped', 'Opposite diagonals', alternate(block(-2, -2, 0, 4, 4, 2)), 32],
  ['adjacent', 'Shared face', block(2, -2, 0, 4, 4, 2), 0],
  ['attached', 'Smaller attachment', block(-1, -1, 2, 2, 2, 1.5), 0],
  ['overlap', 'Equal heights', block(-0.5, -1, 0, 4, 4, 2), 15],
  ['blind', 'Blind bore', cylinder(1.25)],
  ['through', 'Through bore', cylinder(2)],
];

export const wedgeSource = `startshape WEDGE
rule WEDGE {
  MOVETO {z -2}
  LINETO(T) {z 4}
}
rule T {
  VERTEX {x 1 y 3}
  VERTEX {x 1 y 5}
  VERTEX {x 4 y 4}
  CLOSE CAP
}`;
