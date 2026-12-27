export { moved } from '../tetra-section/cases.mjs';
const cube = [
  [-3, -3, -3],
  [3, 3, 3],
];
const shift = 2 ** 25;
export const cases = [
  {
    name: 'Square through the centre',
    bounds: cube,
    plane: [1, 0, 0, 0],
    corners: 4,
    note: 'Each side of the square crosses a face diagonal. The cap needs eight boundary vertices to match the cut box.',
  },
  {
    name: 'Hexagon with six extra points',
    bounds: cube,
    plane: [1, 1, 1, 0],
    mask: 48,
    corners: 6,
    note: 'Flip the source diagonals to switch between twelve and six rim vertices. The section outline and volumes stay the same.',
  },
  {
    name: 'Oblique pentagon',
    bounds: cube,
    plane: [1, 2, 3, 5],
    corners: 5,
    note: 'Five faces meet the plane. The intersections with the source diagonals are generally off centre.',
  },
  {
    name: 'Corner slice',
    bounds: cube,
    plane: [1, 1, 1, 6],
    mask: 48,
    corners: 3,
    note: 'The cut isolates a tetrahedron of volume 9/2. Even a triangular cap can need several triangles.',
  },
  {
    name: 'Along face diagonals',
    bounds: cube,
    plane: [1, -1, 0, 0],
    corners: 4,
    note: 'Two opposite faces already have an edge on the plane. Flipping the diagonals makes the cut cross those faces instead.',
  },
  {
    name: 'Along a face',
    bounds: cube,
    plane: [1, 0, 0, 3],
    corners: 0,
    note: 'Touching a whole face keeps the original box intact. Move the plane inward to create a section.',
  },
  {
    name: 'Offset rectangular box',
    bounds: [
      [-4, -2, -1],
      [4, 3, 2],
    ],
    plane: [2, -3, 1, 0],
    corners: 5,
    note: 'A non-cubic box checks the same construction at different edge lengths. Its volume is 120.',
  },
  {
    name: 'Float32 collapse',
    bounds: [
      [shift - 3, -3, -3],
      [shift + 3, 3, 3],
    ],
    plane: [1, 0, 0, shift + 2.5],
    corners: 4,
    note: 'Near 2²⁵, rounding in world coordinates merges distinct vertices. The exact construction is still shown.',
  },
];
