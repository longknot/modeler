import assert from 'node:assert/strict';
import { cases, moved } from './cases.mjs';
import { auditBuffers, auditLocal, auditShell, section } from './section.mjs';

const rows = [];
for (const c of cases) {
  const result = section(c);
  assert.deepEqual(result, section(c));
  assert.equal(result.loop.length, c.count);
  assert.equal(result.float.ok, c.name !== 'Float32 collapse');
  if (c.count) {
    const [a, b] = result.parts;
    assert.equal(a.cap.length, c.count - 2);
    assert.deepEqual(
      b.cap,
      a.cap.map(([i, j, k]) => [i, k, j]),
    );
    assert.deepEqual(new Set(a.cap.flat()), new Set(result.loop));
  }
  const sizes = result.parts.map((p) => p.skin.length + p.cap.length);
  assert.deepEqual(
    sizes.slice().sort((a, b) => a - b),
    [[4], [4, 4], [4, 6], [4, 8], [8, 8]][result.vertices.length - 4],
  );
  rows.push({
    case: c.name,
    loop: c.count,
    triangles: sizes.join(' + '),
    volume: result.parts.map((p) => p.volume.join('/')).join(' + '),
    float: result.float.ok ? result.float.relativeError : result.float.issue,
  });
}
console.table(rows);
const square = section(cases[0]);
assert.deepEqual(square.volume, [72n, 1n]);
assert.deepEqual(
  square.parts.map((p) => p.volume),
  [
    [36n, 1n],
    [36n, 1n],
  ],
);
assert.deepEqual(
  square.parts.map((p) => p.edges),
  [12, 12],
);
assert.deepEqual(
  section(cases[1]).parts.map((p) => p.volume),
  [
    [63n, 1n],
    [9n, 1n],
  ],
);
assert.deepEqual(
  section(cases[4]).parts.map((p) => p.volume),
  [
    [36n, 1n],
    [36n, 1n],
  ],
);
for (const offset of [-4, -3, 3, 4]) {
  const r = section(moved(cases[0], offset));
  assert.deepEqual(r.loop, []);
  assert.equal(r.parts.length, 1);
  assert.equal(r.parts[0].side, offset > 0 ? -1 : 1);
  assert.deepEqual(r.parts[0].volume, [72n, 1n]);
}
assert.throws(() => section({ ...cases[0], plane: [0, 0, 0, 1] }), /normal/);
assert.throws(
  () => section({ ...cases[0], points: cases[0].points.map(([x, y]) => [x, y, 1]) }),
  /degenerate/,
);
// Realize every nonconstant assignment of -1, 0, +1 at the four
// corners of the regular tetrahedron. Pairwise dot products are -9
// off the diagonal and 27 on it, so n·p_i - h = 36 * labels[i].
const regular = cases[0].points;
let patterns = 0;
for (let code = 0; code < 81; code++) {
  const labels = regular.map((_, i) => (Math.floor(code / 3 ** i) % 3) - 1);
  if (new Set(labels).size === 1) continue;
  const n = [0, 1, 2].map((j) => labels.reduce((s, v, i) => s + v * regular[i][j], 0));
  const h = -9 * labels.reduce((a, b) => a + b, 0);
  const r = section({ points: regular, plane: [...n, h] });
  const plus = labels.filter((x) => x > 0).length;
  const minus = labels.filter((x) => x < 0).length;
  const split = plus > 0 && minus > 0;
  assert.equal(r.loop.length, split ? plus * minus + 4 - plus - minus : 0);
  // A lone corner keeps half of each edge to an opposite sign and
  // all of each edge to a zero. A 2/2 cut divides the volume equally.
  const positive = !plus
    ? 0
    : !minus
      ? 72
      : plus === 1
        ? 72 / 2 ** minus
        : minus === 1
          ? 72 - 72 / 2 ** plus
          : 36;
  const expected = [72 - positive, positive].filter(Boolean).map((v) => [BigInt(v), 1n]);
  assert.deepEqual(
    r.parts.map((p) => p.volume),
    expected,
  );
  assert.equal(r.float.relativeError, 0);
  patterns++;
}
assert.equal(patterns, 78);
console.log('All 78 nonconstant vertex sign assignments passed.');
const { skin, cap } = square.parts[0];
assert.throws(() => auditShell(square.vertices, skin), /edge/);
assert.throws(() => auditShell(square.vertices, [...skin, ...cap, ...cap]), /edge/);
assert.throws(
  () => auditShell(square.vertices, [...skin, ...cap.map((t) => t.slice().reverse())]),
  /edge/,
);
assert.throws(
  () =>
    auditShell(
      square.vertices,
      [...skin, ...cap].map((t) => t.slice().reverse()),
    ),
  /orientation|volume/,
);
const damaged = structuredClone(square);
new Uint32Array(damaged.parts[0].positions.buffer)[0] ^= 1;
assert.throws(() => auditBuffers(damaged), /bits/);

let rejected = 0;
for (const item of cases)
  for (let i = -48; i <= 48; i++) {
    const r = section(moved(item, i / 4));
    if (item.name === 'Float32 collapse') {
      const local = auditLocal(r);
      assert(local.ok);
      assert.equal(local.relativeError, 0);
    }
    if (!r.float.ok) {
      assert.equal(item.name, 'Float32 collapse');
      rejected++;
    }
  }
assert.equal(rejected, 3);
assert.match(section(cases.at(-1)).float.issue, /nonpositive volume/);
console.log('679 slider positions, Float32 rejections:', rejected);
let seed = 271;
const rand = (n) => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 4294967296);
};
const counts = { 3: 0, 4: 0 };
let worst = 0;
for (let trial = 0; trial < 500; trial++) {
  const points = cases[0].points.map((p) => p.map((x) => x + (rand(17) - 8) / 8));
  const normal = [rand(11) - 5, 1 + rand(6), rand(11) - 5];
  const values = points.map((p) => p.reduce((s, x, i) => s + x * normal[i], 0));
  const h = Math.min(...values) * 31 + (1 + rand(30)) * (Math.max(...values) - Math.min(...values));
  const plane = [...normal.map((x) => 31 * x), h];
  const r = section({ points, plane });
  assert(r.float.ok, r.float.issue);
  assert([3, 4].includes(r.loop.length));
  counts[r.loop.length]++;
  worst = Math.max(worst, r.float.relativeError);
  const reverse = section({ points, plane: plane.map((x) => -x) });
  assert.deepEqual(
    reverse.parts.map((p) => p.volume).reverse(),
    r.parts.map((p) => p.volume),
  );
  const permuted = section({ points: [points[1], points[0], ...points.slice(2)], plane });
  assert.deepEqual(
    permuted.parts.map((p) => p.volume),
    r.parts.map((p) => p.volume),
  );
}
assert(counts[3] && counts[4]);
assert(worst < 1e-7);
console.log(
  '500 seeded cases, also with reversed plane and swapped corners',
  counts,
  'max relative volume drift',
  worst,
);
