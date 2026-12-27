// Polygon loops in either winding. All coordinates here are exactly
// representable in binary, even on the finely faceted prism.
export function prism(base, z0, z1) {
  const n = base.length;
  const bottom = base.map((_, i) => i);
  const top = bottom.map((i) => i + n);
  return {
    vertices: [z0, z1].flatMap((z) => base.map((p) => [...p, z])),
    faces: [
      bottom,
      top,
      ...bottom.map((i) => {
        const j = (i + 1) % n;
        return [i, j, top[j], top[i]];
      }),
    ],
  };
}
export function pyramid(base, z, apex) {
  const n = base.length;
  return {
    vertices: [...base.map((p) => [...p, z]), apex],
    faces: [base.map((_, i) => i), ...base.map((_, i) => [i, (i + 1) % n, n])],
  };
}
export function ring(n) {
  return Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [Math.round(128 * Math.cos(a)) / 32, Math.round(128 * Math.sin(a)) / 32];
  });
}
const square = [
  [-4, -4],
  [4, -4],
  [4, 4],
  [-4, 4],
];
const hex = [
  [-4, 0],
  [-2, -3],
  [2, -3],
  [4, 0],
  [2, 3],
  [-2, 3],
];
const tetra = {
  vertices: [
    [3, 3, 3],
    [3, -3, -3],
    [-3, 3, -3],
    [-3, -3, 3],
  ],
  faces: [
    [0, 1, 2],
    [0, 2, 3],
    [0, 1, 3],
    [1, 2, 3],
  ],
};
const octa = {
  vertices: [
    [5, 0, 0],
    [0, 5, 0],
    [-5, 0, 0],
    [0, -5, 0],
    [0, 0, 5],
    [0, 0, -5],
  ],
  faces: [4, 5].flatMap((p) => [0, 1, 2, 3].map((i) => [i, (i + 1) % 4, p])),
};
export const polyhedra = [
  {
    name: 'Prism and pyramid',
    a: prism(hex, -2, 3),
    b: pyramid(
      [
        [-5, -2],
        [2, -5],
        [5, 2],
        [-2, 5],
      ],
      -3,
      [1, 1, 5],
    ),
    note: 'A hexagonal prism meets a skew pyramid. Swap the solids to use eight clipping planes instead of five.',
  },
  {
    name: 'Opposing tetrahedra',
    a: tetra,
    b: { ...tetra, vertices: tetra.vertices.map((p) => p.map((x) => -x)) },
    expected: 36,
    note: 'Two opposing tetrahedra share an octahedron. The six corners lie on the coordinate axes.',
  },
  {
    name: 'Pyramid frustum',
    a: pyramid(square, 0, [0, 0, 8]),
    b: prism(square, 0, 4),
    note: 'The plane halfway up the pyramid removes one eighth of its volume. The lower faces coincide.',
  },
  {
    name: 'Clipped octahedron',
    a: octa,
    b: prism(
      [
        [-3, -3],
        [3, -3],
        [3, 3],
        [-3, 3],
      ],
      -3,
      3,
    ),
    note: 'Six planes trim the six tips. The resulting solid has eight hexagons and six squares.',
  },
  {
    name: 'Sixteen-sided prism',
    a: prism(square, -4, 4),
    b: prism(ring(16), -3, 3),
    note: 'Eighteen planes carve a faceted prism from a larger solid. Swap the solids to test containment in the other direction.',
  },
];
