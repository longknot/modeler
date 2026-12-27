// A and B form the crease. C and D are the two free corners.
// Each plane [nx,ny,nz,h] means n · p = h.
const book = [
  [0, 0, 0],
  [0, 9, 0],
  [-7, 2, 0],
  [0, 4, 7],
];
const tilted = [
  [-1, -5, 0],
  [1, 5, 1],
  [-8, 2, 0],
  [-1, -1, 8],
];
const large = 2 ** 24;
export const cases = [
  {
    name: 'Oblique fold',
    points: tilted,
    plane: [-1, 3, 2, -4],
    triangles: 6,
    note: 'The plane hits the crease one third of the way from A to B. The two projections use different coordinates for P.',
  },
  {
    name: 'Right angle',
    points: book,
    plane: [0, 1, 0, 5],
    triangles: 6,
    note: 'A level cut crosses two perpendicular faces. Each face splits into a triangle and a quadrilateral.',
  },
  {
    name: 'Through a corner',
    points: book,
    plane: [0, 1, 0, 2],
    triangles: 5,
    note: 'The cut runs through C. Reusing its existing ID avoids a duplicate corner and a zero-area triangle.',
  },
  {
    name: 'Through A',
    points: book,
    plane: [1, 1, -1, 0],
    triangles: 4,
    note: 'The cut starts right at A on both faces. The shared edge stays whole.',
  },
  {
    name: 'Along the crease',
    points: book,
    plane: [1, 0, 1, 0],
    triangles: 2,
    note: 'Both endpoints lie in the plane. The crease is already an edge of each triangle.',
  },
  {
    name: 'Outside the fold',
    points: book,
    plane: [0, 1, 0, 10],
    triangles: 2,
    note: 'The plane misses the entire patch. Neither triangle needs to be subdivided.',
  },
  {
    name: 'Float32 collapse',
    points: book.map(([x, y, z]) => [x, y + large, z]),
    plane: [0, 1, 0, large + 1],
    triangles: 6,
    note: 'At 2²⁴, moving one unit along Y is lost in Float32. P collapses onto A. The exact subdivision still exists, but emitting this mesh would be unsafe.',
  },
];
export const names = ['A', 'B', 'C', 'D'];
export function moved(item, offset) {
  const [x, y, z, h] = item.plane;
  return { ...item, plane: [x, y, z, h + offset] };
}
