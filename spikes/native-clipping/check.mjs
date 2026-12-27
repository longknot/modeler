import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { examples, scene } from '../boolean-sweep/fixtures.mjs';
import { load } from './bundle.mjs';
import { box, disk, examplesOfContact, ops, random, shape, stress } from './cases.mjs';
import { coordinates } from './exact.mjs';
import { attempt } from './filtered.mjs';

const native = await load(true);
const ref = await load(false);
const filtered = await load('filtered');
const report = { paths: {}, mdg: [], differential: {}, special: [], precision: [] };
const opTest = {
  union: (flags) => flags.some(Boolean),
  intersection: (flags) => flags.every(Boolean),
  difference: (flags) => flags[0] && !flags.slice(1).some(Boolean),
  xor: (flags) => flags.reduce((s, v) => s !== v, false),
};
function area(ring) {
  const [x, y] = ring[0];
  let total = 0;
  for (let i = 1; i < ring.length - 1; i++) {
    const [a, b] = ring[i];
    const [c, d] = ring[i + 1];
    total += (a - x) * (d - y) - (b - y) * (c - x);
  }
  return total / 2;
}
const size = (polys) => polys.flat().reduce((s, r) => s + area(r), 0);
function contains(polys, x, y) {
  let yes = false;
  for (const poly of polys)
    for (const r of poly)
      for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        const [a, b] = r[j];
        const [c, d] = r[i];
        if (b > y !== d > y && x < a + ((y - b) * (c - a)) / (d - b)) yes = !yes;
      }
  return yes;
}
const groups = (polys) =>
  polys
    .map((p) => p.length)
    .sort((a, b) => a - b)
    .join('/');
const close = (a, b) =>
  assert(Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(b)), `Area ${a} disagrees with ${b}`);
function checkShape(polys) {
  for (const poly of polys)
    for (const [i, ring] of poly.entries()) {
      assert(ring.length >= 4);
      assert.deepEqual(ring[0], ring.at(-1));
      const seen = new Set();
      for (const [x, y] of ring.slice(0, -1)) {
        assert(Number.isFinite(x) && Number.isFinite(y));
        const key = `${x},${y}`;
        assert(!seen.has(key), `Repeated vertex ${key}`);
        seen.add(key);
      }
      assert(i === 0 ? area(ring) > 0 : area(ring) < 0);
    }
}
function profilePolys(p) {
  return p.polygonStarts.map((start, i) =>
    p.contours.slice(start, p.polygonStarts[i + 1]).map((c) => {
      const xy = c.points.map((p) => p.position.slice(0, 2));
      return [...xy, xy[0]];
    }),
  );
}
function nearMesh(r) {
  const { positions: p } = r.buffers;
  let lower = 0;
  let upper = 0;
  let minEdge = Number.POSITIVE_INFINITY;
  for (let i = 0; i < p.length; i += 12) {
    if (p[i + 2] !== p[i + 6] || p[i + 2] !== p[i + 10]) continue;
    const a =
      Math.abs(
        (p[i + 4] - p[i]) * (p[i + 9] - p[i + 1]) - (p[i + 5] - p[i + 1]) * (p[i + 8] - p[i]),
      ) / 2;
    if (p[i + 2] === 0) lower += a;
    else upper += a;
  }
  const rings = profilePolys(r.profile);
  const surface = size(rings);
  const expected = r.profile.cap ? surface : 0;
  assert(Math.abs(lower - expected) < 1e-5 && Math.abs(upper - expected) < 1e-5);
  for (const ring of rings.flat())
    for (let i = 1; i < ring.length; i++)
      minEdge = Math.min(
        minEdge,
        Math.hypot(ring[i][0] - ring[i - 1][0], ring[i][1] - ring[i - 1][1]),
      );
  return {
    groups: groups(rings),
    points: rings.flat().reduce((n, r) => n + r.length - 1, 0),
    area: surface,
    minEdge: Number.isFinite(minEdge) ? minEdge : null,
    triangles: p.length / 12,
  };
}

for (const [name, source] of examples) {
  const before = ref.sample(ref.read(source));
  const after = native.sample(native.read(source));
  assert(before.ok && after.ok, name);
  assert.deepEqual(after, native.sample(native.read(source)));
  assert.deepEqual(filtered.sample(filtered.read(source)), after, name);
  assert.equal(before.profile.cap, after.profile.cap);
  const a = nearMesh(before);
  const b = nearMesh(after);
  close(a.area, b.area);
  const u = profilePolys(before.profile);
  const v = profilePolys(after.profile);
  checkShape(v);
  for (let i = 0; i < 34; i++)
    for (let j = 0; j < 28; j++) {
      const x = (i - 17 + 0.147) / 5;
      const y = (j - 14 + 0.287) / 5;
      assert.equal(contains(u, x, y), contains(v, x, y));
    }
  const changes = ['positions', 'normals', 'weights', 'colors', 'bones'].filter(
    (k) => !isDeepStrictEqual(before.buffers[k], after.buffers[k]),
  );
  const distances = (s, t) =>
    s.flat(2).map(([x, y]) => Math.min(...t.flat(2).map(([u, v]) => Math.hypot(u - x, v - y))));
  const vertexDistance = Math.max(0, ...distances(u, v), ...distances(v, u));
  report.mdg.push({
    name,
    changes,
    vertexDistance,
    reference: a,
    native: b,
    profile: isDeepStrictEqual(before.profile, after.profile),
    mesh: isDeepStrictEqual(before.buffers, after.buffers),
  });
}
for (const [name, source] of [
  [
    'Oversized intermediate',
    scene('intersect(union(A,B),A)', {
      A: '4100*{rz .08780487804878049} VERTEX {x 1} CLOSE CAP',
      B: 'x 4 4100*{rz .08780487804878049} VERTEX {x 1} CLOSE',
    }),
  ],
  [
    'Invalid source',
    scene('union(A,B)', {
      A: 'VERTEX {} VERTEX {x 3 y 2} VERTEX {y 2} VERTEX {x 2} CLOSE',
      B: 'VERTEX {} VERTEX {x 1} VERTEX {y 1} CLOSE',
    }),
  ],
]) {
  const a = ref.sample(ref.read(source));
  const b = native.sample(native.read(source));
  assert.equal(a.diagnostics[0].code, 'GEO-E005', name);
  assert.deepEqual(a.diagnostics, b.diagnostics);
  assert.deepEqual(filtered.sample(filtered.read(source)).diagnostics, a.diagnostics);
}
console.log(
  '16 MDG examples, CAP, deterministic builds, intermediate limit and invalid source passed.',
  report.mdg.filter((r) => r.mesh).length,
  'matching meshes.',
);

function compare(op, input, family) {
  report.differential[family] ??= {
    cases: 0,
    fast: 0,
    groupDifferences: 0,
    referenceErrors: 0,
    areaDifferences: 0,
    first: null,
  };
  const summary = report.differential[family];
  if (attempt(op, input)) summary.fast++;
  summary.cases++;
  const result = native.raw(op, input);
  checkShape(result);
  assert.deepEqual(filtered.raw(op, input), result, `Filter mismatch ${family} ${summary.cases}`);
  const permuted = input.map((poly) =>
    poly
      .slice()
      .reverse()
      .map((rings) => rings.map((r) => [...r.slice(1), r[0]])),
  );
  if (op === 'difference') permuted.push(...permuted.splice(1).reverse());
  else permuted.reverse();
  assert.deepEqual(
    filtered.raw(op, permuted),
    result,
    `Filter order dependence ${family} ${summary.cases}`,
  );
  assert.deepEqual(native.raw(op, permuted), result, `Order dependence ${family} ${summary.cases}`);
  let other;
  try {
    other = ref.raw(op, input);
  } catch (err) {
    summary.referenceErrors++;
    summary.first ??= { case: summary.cases, op, error: err.message };
    return result;
  }
  if (Math.abs(size(result) - size(other)) > 1e-8 * Math.max(1, Math.abs(size(result))))
    summary.areaDifferences++;
  if (groups(result) !== groups(other)) {
    summary.groupDifferences++;
    summary.first ??= { case: summary.cases, op, actual: groups(result), reference: groups(other) };
  }
  return result;
}

// Independently derive every directed unit segment of the exact boundary
// on a 12x12 integer grid. This also catches internal walls and duplicate edges.
const key = (x, y, u, v) => `${x},${y}>${u},${v}`;
function cells(op, boxes, actual) {
  const expected = new Set();
  const got = [];
  let count = 0;
  for (let y = 0; y < 12; y++)
    for (let x = 0; x < 12; x++) {
      if (!opTest[op](boxes.map(([a, b, w, h]) => x >= a && x < a + w && y >= b && y < b + h)))
        continue;
      count++;
      const square = box(x, y, 1, 1);
      for (let i = 0; i < 4; i++) {
        const a = square[i];
        const b = square[(i + 1) % 4];
        if (!expected.delete(key(...b, ...a))) expected.add(key(...a, ...b));
      }
    }
  for (const ring of actual.flat())
    for (let k = 1; k < ring.length; k++) {
      const [x, y] = ring[k - 1];
      const [u, v] = ring[k];
      assert((x === u || y === v) && [x, y, u, v].every(Number.isInteger));
      const dx = Math.sign(u - x);
      const dy = Math.sign(v - y);
      for (let a = x, b = y; a !== u || b !== v; a += dx, b += dy)
        got.push(key(a, b, a + dx, b + dy));
    }
  assert.deepEqual(got.sort(), [...expected].sort());
  assert.equal(size(actual), count);
}
const rand = random(0x5ca112);
const int = (n) => Math.floor(rand() * n);
for (let i = 0; i < 1000; i++) {
  const coords = Array.from({ length: 2 + int(4) }, () => [int(8), int(8), 1 + int(5), 1 + int(5)]);
  const input = coords.map((c) => shape(box(...c)));
  for (const op of ops) cells(op, coords, compare(op, input, 'rectangles'));
}
console.log('4000 integer operations passed the independent directed boundary oracle.');

for (let i = 0; i < 300; i++) {
  const input = Array.from({ length: 2 + int(3) }, () => {
    const x = rand() * 2 - 1;
    const y = rand() * 2 - 1;
    const n = 3 + int(11);
    const p = Array.from({ length: n }, (_, j) => {
      const r = 0.55 + rand() * 0.75;
      const a = (j * 2 * Math.PI) / n;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    });
    return shape(p);
  });
  for (const op of ops) {
    const p = compare(op, input, 'radial');
    for (let j = 0; j < 64; j++) {
      const x = rand() * 5 - 2.5;
      const y = rand() * 5 - 2.5;
      assert.equal(contains(p, x, y), opTest[op](input.map((poly) => contains(poly, x, y))));
    }
  }
}
console.log('1200 radial cases passed 76800 membership checks.');
for (const [name, ...input] of examplesOfContact)
  for (const op of ops) {
    const p = compare(op, input, 'contacts');
    for (let i = 0; i < 200; i++) {
      const x = rand() * 12 - 6;
      const y = rand() * 12 - 6;
      assert.equal(contains(p, x, y), opTest[op](input.map((poly) => contains(poly, x, y))), name);
    }
    if (name === 'Donut and island' && op === 'union') assert.equal(groups(p), '1/2');
    if (name === 'Four wedges' && op === 'union') assert.equal(groups(p), '1/1/1/1');
    if (name === 'Tangent hole' && op === 'difference') assert.equal(groups(p), '2');
    report.special.push({ name, op, groups: groups(p), area: size(p) });
  }
for (const [name, op, input] of stress()) {
  report.paths[name] = attempt(op, input) ? 'filtered' : 'exact';
  const result = native.raw(op, input);
  checkShape(result);
  assert.deepEqual(filtered.raw(op, input), result, name);
  close(size(result), size(ref.raw(op, input)));
  if (name === '32 cutters') assert.equal(groups(result), '33');
  if (name === 'Crossed strips') assert.equal(result.length, 900);
}
// A cut that skims an edge at 1/3, testing correctly rounded rational output.
const rational = native.raw('intersection', [
  shape(box(0, 0, 2, 2)),
  shape([
    [-1, -1],
    [2, 1],
    [2, 3],
  ]),
]);
assert(rational.flat(2).some(([x, y]) => x === 0 && y === 1 / 3));
for (const v of [Number.MIN_VALUE, 2 ** -1022, 2 ** -34, 1 / 3, 1e16, Number.MAX_VALUE]) {
  const space = coordinates([
    shape([
      [v, 0],
      [Number.MIN_VALUE, 0],
      [0, v],
    ]),
  ]);
  const a = space.input([v, 0]);
  assert.equal(space.output({ x: a.x * 3n, y: 0n, w: 3n })[0], v);
}
// Scale-relative binary gaps and slivers. The Modeler classifier has its
// own absolute tolerances, so these directly exercise the kernel.
for (const power of [-400, -20, 0, 18, 360])
  for (const bits of [12, 35, 48, 52]) {
    const s = 2 ** power;
    const w = s * 2 ** -bits;
    const a = shape(box(0, 0, s, s));
    const gap = shape(box(s + w, 0, s, s));
    const slice = shape(box(s - w, 0, s, s));
    const separate = native.raw('union', [a, gap]);
    const narrow = native.raw('intersection', [a, slice]);
    assert.deepEqual(filtered.raw('union', [a, gap]), separate);
    assert.deepEqual(filtered.raw('intersection', [a, slice]), narrow);
    assert.equal(separate.length, 2);
    assert.equal(narrow.length, 1);
    assert.equal(size(narrow), s * w);
    let refGap;
    let refSlice;
    try {
      refGap = ref.raw('union', [a, gap]).length;
      refSlice = ref.raw('intersection', [a, slice]).length;
    } catch {
      refSlice = 'error';
    }
    report.precision.push({ power, bits, refGap, refSlice });
  }
for (const bits of [12, 28, 44, 52]) {
  const d = 2 ** -bits;
  const a = shape([
    [0, 0],
    [2, d],
    [2, 1],
    [0, 1],
  ]);
  const b = shape([
    [0, d],
    [2, 0],
    [2, 1],
    [0, 1],
  ]);
  const p = native.raw('intersection', [a, b]);
  assert(p.flat(2).some(([x, y]) => x === 1 && y === d / 2));
}
const huge = 2 ** 42;
assert.equal(
  size(
    native.raw('intersection', [
      shape(box(huge, huge, 4, 4)),
      shape(box(huge + 1, huge + 2, 4, 4)),
    ]),
  ),
  6,
);
assert.equal(
  native.raw('union', [shape(disk(0, 0, 1, 4100)), shape(disk(5, 0, 1, 4100))]).length,
  2,
);
// The top of this triangular sliver has distinct rational endpoints
// (1, 2^-55) and (1 + 2^-55, 2^-55) that round to one double pair.
for (const kernel of [native, filtered]) {
  const triangle = shape([
    [1, 0],
    [2, 1],
    [1, 1],
  ]);
  const strip = shape(box(0, -0.125, 3, 0.125 + 2 ** -55));
  assert.throws(
    () => kernel.raw('intersection', [triangle, strip]),
    /collapses at binary64 output/,
  );
}
console.log(report.differential);
for (const row of Object.values(report.differential))
  assert.equal(row.areaDifferences + row.groupDifferences + row.referenceErrors, 0);
await writeFile(new URL('checks.json', import.meta.url), `${JSON.stringify(report, null, 2)}\n`);
