export const ops = ['union', 'intersection', 'difference', 'xor'];
export const box = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
];
export const shape = (ring) => [[ring]];
export const disk = (x, y, r, n) =>
  Array.from({ length: n }, (_, i) => {
    const a = (2 * Math.PI * i) / n;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
function slats(angle, n) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return Array.from({ length: n }, (_, i) => [
    box(-1, -0.8 + (i * 1.6) / n, 2, 0.8 / n).map(([x, y]) => [x * c - y * s, x * s + y * c]),
  ]);
}
export function stress() {
  const sl = slats(Math.PI / 4, 96);
  const stripes = slats(0, 30);
  const diskA = shape(disk(-0.52, 0, 1.8, 512));
  const diskB = shape(disk(0.52, 0.11, 1.8, 512));
  return [
    ['Two boxes', 'union', [shape(box(0, 0, 3, 2)), shape(box(1, 1, 3, 2))]],
    ['Lens 1024', 'intersection', [diskA, diskB]],
    ['Disjoint disks', 'intersection', [diskA, shape(disk(5, 0, 1.8, 512))]],
    ['Identical disks', 'xor', [diskA, diskA]],
    ['Crossed strips', 'intersection', [stripes, slats(Math.PI / 2, 30)]],
    ['Diagonal slats', 'union', [sl.slice(0, 48), sl.slice(48)]],
    ['Nested rings', 'difference', [shape(disk(0, 0, 3, 256)), shape(disk(0, 0, 1.5, 256))]],
    [
      '32 cutters',
      'difference',
      [
        shape(box(-10, -10, 20, 20)),
        ...Array.from({ length: 32 }, (_, i) =>
          shape(box((i % 8) * 2 - 8, Math.floor(i / 8) * 2 - 4, 1, 1)),
        ),
      ],
    ],
  ];
}
export const examplesOfContact = [
  ['Partial overlap', shape(box(0, 0, 3, 2)), shape(box(1, 2, 4, 2))],
  ['Shared side', shape(box(0, 0, 2, 2)), shape(box(2, 0, 2, 2))],
  ['Single vertex', shape(box(-2, -2, 2, 2)), shape(box(0, 0, 2, 2))],
  [
    'Tangent hole',
    shape(box(-2, -2, 4, 4)),
    shape([
      [0, -2],
      [1, 0],
      [0, 1],
      [-1, 0],
    ]),
  ],
  [
    'Donut and island',
    [[box(-5, -5, 10, 10), box(-3, -3, 6, 6).reverse()]],
    shape(box(-2, -2, 4, 4)),
  ],
  [
    'Four wedges',
    ...Array.from({ length: 4 }, (_, i) =>
      shape(
        [
          [0, 0],
          [3, 0],
          [2, 1],
        ].map(
          ([x, y]) =>
            [
              [x, y],
              [-y, x],
              [-x, -y],
              [y, -x],
            ][i],
        ),
      ),
    ),
  ],
  ['Empty', [], shape(box(1, 2, 3, 4))],
  [
    'Three concurrent edges',
    shape([
      [-3, -3],
      [3, 3],
      [-3, 3],
    ]),
    shape([
      [3, -3],
      [-3, 3],
      [-3, -3],
    ]),
    shape([
      [0, -5],
      [4, 0],
      [0, 5],
    ]),
  ],
];
export function random(start) {
  let seed = start;
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
