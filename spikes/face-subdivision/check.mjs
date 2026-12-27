import assert from 'node:assert/strict';
import { compare, exact, intersection, turn } from '../../src/geometry/clipping/rational.ts';
import { auditIndex } from './audit-index.mjs';
import { audit } from './audit.mjs';
import { cases, triangle } from './cases.mjs';
import { subdivide } from './subdivide.mjs';

function run(source, cuts, expected) {
  const mesh = subdivide(source, cuts);
  const summary = audit(source, cuts, mesh);
  assert.deepEqual(audit(source, cuts, mesh, { indexed: true }), summary);
  if (expected !== undefined) assert.equal(mesh.faces.length, expected);
  const reversed = cuts.map(([a, b]) => [b, a]).reverse();
  assert.deepEqual(subdivide([source[2], source[1], source[0]], reversed), mesh);
  assert.deepEqual(subdivide(source, cuts), mesh);
  return { mesh, summary };
}
// Distinct X coordinates round to 1 in binary64. Equal-Y ties must
// include the entire boundary, including the horizontal middle point.
const w = 1n << 64n;
const tiny = [0n, 1n, 2n, 3n].map((n) => ({ x: w + n, y: w, w }));
assert.deepEqual(auditIndex(tiny).query([0, 2]).sort(), [0, 1, 2]);
const rows = [];
for (const { name, cuts, faces } of cases) {
  const { mesh, summary } = run(triangle, cuts, faces);
  rows.push({
    name,
    faces,
    vertices: mesh.points.length,
    edges: mesh.edges.length,
    triangles: mesh.triangles.length,
    ...summary,
  });
  if (name === 'Six-way junction')
    assert.equal(mesh.points.filter((p) => p.x === 48n && p.y === 20n && p.w === 3n).length, 1);
  if (name === 'Twin windows') assert.equal(summary.retries, 1);
  if (name === 'Collinear rim') assert.equal(summary.restored, 8);
}
console.table(rows);
for (const { cuts } of cases)
  for (let x = 0.5; x < 32; x++)
    run(triangle, [
      ...cuts,
      [
        [x, -1],
        [x, 21],
      ],
    ]);
console.log('All 352 extra cut positions passed.');
// At 32 or more segments the production spatial index replaces direct pairs.
run(
  triangle,
  Array.from({ length: 34 }, (_, i) => [
    [-1, 1 + i / 2],
    [33, 1 + i / 2],
  ]),
  35,
);
run(triangle, [], 1);
run(
  triangle,
  [
    [
      [-4, 5],
      [-8, 2],
    ],
    [
      [-3, -1],
      [0, 0],
    ],
  ],
  1,
);
run(
  triangle,
  [
    [
      [0, 0],
      [32, 0],
    ],
    [
      [32, 0],
      [0, 0],
    ],
  ],
  1,
);
assert.throws(
  () =>
    subdivide(triangle, [
      [
        [8, 0],
        [8, 5],
      ],
    ]),
  /non-separating/,
);
assert.throws(
  () =>
    subdivide(triangle, [
      [
        [3, 2],
        [3, 2],
      ],
    ]),
  /zero length/,
);
assert.throws(
  () =>
    subdivide(
      [
        [0, 0],
        [1, 1],
        [2, 2],
      ],
      [],
    ),
  /degenerate/,
);
assert.throws(
  () =>
    subdivide(triangle, [
      [
        [Number.NaN, 0],
        [0, 1],
      ],
    ]),
  /finite/,
);

// A cut endpoint must remain identical in adjacent triangles with opposite winding.
const lower = [
  [0, 0],
  [16, -20],
  [32, 0],
];
const across = [
  [
    [11, -5],
    [17, 9],
  ],
];
const shared = intersection(...triangle.slice(0, 2).map(exact), ...across[0].map(exact));
for (const source of [triangle, lower]) {
  const { mesh } = run(
    source,
    [
      [
        [11, -5],
        [17, 9],
      ].map(([x, y]) => [3 * x - 28, 3 * y - 4]),
    ],
    2,
  );
  assert(mesh.points.some((p) => compare(p, shared) === 0));
}

// Audit failures must be observable, even when total covered area looks right.
const bad = subdivide(triangle, cases[0].cuts);
bad.triangles[0].reverse();
assert.throws(() => audit(triangle, cases[0].cuts, bad), /orientation/);
const missing = subdivide(triangle, []);
assert.throws(() => audit(triangle, cases[0].cuts, missing), /coverage/);

assert.throws(() => audit(triangle, cases[0].cuts, bad, { indexed: true }), /orientation/);
assert.throws(() => audit(triangle, cases[0].cuts, missing, { indexed: true }), /coverage/);
let seed = 7021;
const random = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((n * seed) / 4294967296);
};
let max = 0;
for (let i = 0; i < 200; i++) {
  const cuts = Array.from({ length: 1 + random(7) }, () => [
    [random(35) - 1, -2],
    [random(35) - 1, 22],
  ]);
  const { mesh } = run(triangle, cuts);
  max = Math.max(max, mesh.triangles.length);
}
console.log('200 seeded line sets passed. Largest triangle count', max);
// No epsilon weld. The small gap survives even far from the origin.
const big = 2 ** 35;
const shift = ([x, y]) => [big + x, big + y];
const parallel = [5, 5 + 2 ** -16].map((y) =>
  [
    [-1, y],
    [34, y],
  ].map(shift),
);
run(triangle.map(shift), parallel, 3);
console.log('Shared edge, near miss, invalid input and negative controls passed.');
