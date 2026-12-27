const regular = [
  [3, 3, 3],
  [3, -3, -3],
  [-3, 3, -3],
  [-3, -3, 3],
];
const shift = 2 ** 25;
export const cases = [
  {
    name: 'Square section',
    points: regular,
    plane: [1, 0, 0, 0],
    count: 4,
    note: 'A plane halfway between opposite edges divides the volume equally. Both caps share one diagonal.',
  },
  {
    name: 'Corner cut',
    points: regular,
    plane: [1, 1, 1, 3],
    count: 3,
    note: 'The small tetrahedron has half the original edge length and one eighth of the volume.',
  },
  {
    name: 'Oblique section',
    points: [
      [4, 3, 4],
      [3, -4, -3],
      [-2, 4, -3],
      [-3, -2, 3],
    ],
    plane: [3, 1, -1, 3],
    count: 4,
    note: 'The four section points have different denominators. Compare the exact volumes with the rounded buffers.',
  },
  {
    name: 'Through a vertex',
    points: regular,
    plane: [1, 2, -3, 0],
    count: 3,
    note: 'The plane passes through one vertex. Two new intersections complete the loop.',
  },
  {
    name: 'Through an edge',
    points: regular,
    plane: [1, -1, 0, 0],
    count: 3,
    note: 'Two original vertices form a section edge. Only one new vertex is needed.',
  },
  {
    name: 'Along a face',
    points: regular,
    plane: [1, 1, 1, -3],
    count: 0,
    note: 'The plane coincides with a face. Move it inward to cut a small slice.',
  },
  {
    name: 'Float32 collapse',
    points: regular.map(([x, y, z]) => [x + shift, y, z]),
    plane: [1, 0, 0, shift + 2.5],
    count: 4,
    note: 'At this scale the cut and an original edge can round to the same X coordinate. Inspect the buffer checks.',
  },
];
export function moved(item, offset) {
  const [x, y, z, h] = item.plane;
  return { ...item, plane: [x, y, z, h + offset] };
}
