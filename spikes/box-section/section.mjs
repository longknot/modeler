import { gcd, point } from '../folded-seam/fold.mjs';
import { sectionConvex } from '../tetra-section/section.mjs';

// Each ring runs counterclockwise as seen from outside the box.
// The corresponding mask bit selects its other diagonal.
export const quads = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [2, 3, 7, 6],
  [3, 0, 4, 7],
];
export function section({ bounds: [lo, hi], plane, mask = 0 }) {
  if (!lo.every((x, j) => x < hi[j])) throw Error('degenerate box');
  const [x, y, z] = lo;
  const [u, v, w] = hi;
  const vertices = [
    [x, y, z],
    [u, y, z],
    [u, v, z],
    [x, v, z],
    [x, y, w],
    [u, y, w],
    [u, v, w],
    [x, v, w],
  ].map(point);
  const faces = quads.flatMap(([a, b, c, d], i) =>
    mask & (1 << i)
      ? [
          [a, b, d],
          [b, c, d],
        ]
      : [
          [a, b, c],
          [a, c, d],
        ],
  );
  // Multiply the exact widths before rounding, independently of faces.
  const a = vertices[0];
  const b = vertices[6];
  const n = [0, 1, 2].reduce((s, i) => s * (b[i] * a[3] - a[i] * b[3]), 1n);
  const d = (a[3] * b[3]) ** 3n;
  const f = gcd(n, d);
  return sectionConvex(vertices, faces, plane, [n / f, d / f]);
}
