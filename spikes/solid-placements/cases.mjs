// Fixed operand A and transformed operand B. Each spans [-1,1] before placement.
const square = [
  [-1, -1],
  [-1, 1],
  [1, 1],
  [1, -1],
];
const fork = [
  [-1, -1],
  [-1, 1],
  [-0.4, 1],
  [-0.4, -0.4],
  [0.4, -0.4],
  [0.4, 1],
  [1, 1],
  [1, -1],
];
function profile(vertices) {
  return vertices.map(([x, y]) => `VERTEX {x ${x} y ${y}}`).join('\n');
}
// Pin the four cardinal points so x 2 is a contact even at binary64 precision.
const cylinder = Array.from({ length: 24 }, (_, i) =>
  [0, 6].map((shift) => Math.cos(((i - shift) * Math.PI) / 12).toFixed(12)),
);
const rims = { box: profile(square), cylinder: profile(cylinder), fork: profile(fork) };
export function source(shape, pose = '') {
  if (shape === 'ball')
    return `startshape MAIN
rule MAIN { BALL {${pose}} }`;
  if (!Object.hasOwn(rims, shape)) throw Error(shape);
  return `startshape MAIN
rule MAIN { BODY {${pose}} }
rule BODY {
  MOVETO {z -1}
  LINETO(RIM) {z 2}
}
rule RIM {
  ${rims[shape]}
  CLOSE CAP
}`;
}
const pairs = [
  ['ball', 'ball'],
  ['ball', 'box'],
  ['cylinder', 'box'],
  ['cylinder', 'cylinder'],
  ['fork', 'box'],
];
const poses = {
  centered: '',
  tiny: 'x .00000001',
  short: 'x .1',
  half: 'x .5',
  unit: 'x 1',
  offset: 'x 1.5 y .1 z .2',
  rotate: 'rz 1',
  turn: 'x .35 rz 5',
  compound: 'x .47 y .11 rz 17',
  diagonal: 'x .5 y -.25 rz 45',
  tilt: 'x .35 y .2 z -.1 rx 31 ry 13',
  small: 's .25',
  inset: 'x .25 y .125 z .0625 s .5',
  large: 'x .5 s 2',
  tiltedSmall: 'x .25 y .1 z .3 ry 23 s .65',
  cap: 'z 1.9999',
  overlap: 'x 1.99999999',
  touch: 'x 2',
  gap: 'x 2.00000001',
  apart: 'x 2.1',
};
export const cases = pairs.flatMap(([a, b]) =>
  Object.entries(poses).map(([name, pose]) => ({
    id: `${a}-${b}/${name}`,
    a,
    b,
    pose,
  })),
);
