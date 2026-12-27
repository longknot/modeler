export const triangle = [
  [0, 0],
  [32, 0],
  [16, 20],
];
const path = (...points) => points.slice(1).map((b, i) => [points[i], b]);
const loop = (...points) => path(...points, points[0]);
const window = loop([8, 3], [22, 3], [19, 10], [15, 13], [11, 10]);
export const cases = [
  {
    name: 'Single chord',
    faces: 2,
    cuts: [
      [
        [4, 5],
        [24, 10],
      ],
    ],
    note: 'Both endpoints split the outer rim. Each side of the cut must contain the same seam edge in opposite directions.',
  },
  {
    name: 'Bent seam',
    faces: 2,
    cuts: path([4, 5], [11, 8], [15, 5], [19, 11], [24, 10]),
    note: 'Four segments make one cut. The bends belong to both faces and the triangles must follow every turn.',
  },
  {
    name: 'Independent cuts',
    faces: 4,
    cuts: [5, 10, 15].map((y) => [
      [(y * 4) / 5, y],
      [32 - (y * 4) / 5, y],
    ]),
    note: 'Each chord separates one more region. A narrow strip is triangulated independently of its neighbours.',
  },
  {
    name: 'Interior loop',
    faces: 2,
    cuts: window,
    note: 'The outer face has a hole. The inner face fills that hole with its own triangles. Both use the same five edges.',
  },
  {
    name: 'Corner crossing',
    faces: 2,
    cuts: [
      [
        [14, 24],
        [28, -4],
      ],
    ],
    note: 'The line enters exactly at the top corner. Reusing the corner avoids a zero-length edge. Only the part inside the triangle survives.',
  },
  {
    name: 'Coincident cuts',
    faces: 2,
    cuts: [
      [
        [4, 5],
        [20, 5],
      ],
      [
        [28, 5],
        [9, 5],
      ],
      [
        [20, 5],
        [9, 5],
      ],
    ],
    note: 'Three overlapping segments produce one seam. Their endpoints still divide it into three mandatory edges.',
  },
  {
    name: 'Six-way junction',
    faces: 6,
    cuts: [
      [
        [0, 0],
        [24, 10],
      ],
      [
        [32, 0],
        [8, 10],
      ],
      [
        [16, 20],
        [16, 0],
      ],
    ],
    note: 'Three medians meet at (16, 20/3). All six faces reference one exact rational vertex, even though its decimal expansion never ends.',
  },
  {
    name: 'Collinear rim',
    faces: 2,
    cuts: [
      ...path([0, 0], [4, 0], [12, 0], [15, 0], [25, 0], [32, 0]),
      ...path([8, 10], [12, 10], [18, 10], [24, 10]),
    ],
    note: 'Straight edges carry mandatory vertices. Triangulate the corners first, then split the incident triangles to restore the full edge chains.',
  },
  {
    name: 'Nested loops',
    faces: 3,
    cuts: [...window, ...loop([13, 5], [18, 5], [16, 9])],
    note: 'Three nested boundaries give three filled regions. Assigning each hole to its nearest enclosing face avoids double coverage.',
  },
  {
    name: 'Twin windows',
    faces: 3,
    cuts: [...loop([6, 3], [12, 3], [12, 9]), ...loop([19, 3], [26, 3], [19, 9])],
    note: 'Two separate inner loops both belong to the same outer face. The triangulation must keep both openings clear.',
  },
  {
    name: 'T junction',
    faces: 3,
    cuts: [
      [
        [4, 5],
        [28, 5],
      ],
      [
        [13, 5],
        [13, 0],
      ],
    ],
    note: 'A cut ends on another cut. The opposite face needs the extra vertex too, even though the seam is straight on that side.',
  },
];
