import assert from 'node:assert/strict';
import { cross, cycle, dot, key, normal } from '../folded-seam/fold.mjs';
import { auditLocal, auditShell } from '../tetra-section/section.mjs';
import { cases, moved } from './cases.mjs';
import { section } from './section.mjs';

// Independent volume oracle for integer boxes. Reflect the axes with
// negative coefficients and integrate the clipped simplex by inclusion-
// exclusion. Unconstrained axes just multiply its volume.
function expected({ bounds: [lo, hi], plane: input }) {
  const plane = input.map((x) => 4 * x); // Quarter-step offsets.
  const widths = lo.map((x, i) => hi[i] - x);
  const start = lo.reduce((s, x, i) => s + plane[i] * (plane[i] < 0 ? hi[i] : x), 0);
  const total = widths.reduce((a, b) => a * b);
  const terms = [[BigInt(plane[3] - start), 1n]];
  let denominator = 1n;
  let free = 1n;
  let rank = 0;
  for (const [i, w] of widths.entries()) {
    const a = Math.abs(plane[i]);
    if (!a) {
      free *= BigInt(w);
      continue;
    }
    denominator *= BigInt(++rank * a);
    terms.push(...terms.map(([h, s]) => [h - BigInt(a * w), -s]));
  }
  const below = free * terms.reduce((v, [h, s]) => (h > 0n ? v + s * h ** BigInt(rank) : v), 0n);
  return [below, BigInt(total) * denominator - below]
    .filter((v) => v > 0n)
    .map((v) => [v, denominator]);
}
// Independently identify every source diagonal that crosses the plane
// in its interior. No rounded positions or cap topology enter this list.
function diagonalHits({ plane, mask = 0 }, { vertices, restored }) {
  const defaults = [
    [0, 2],
    [4, 6],
    [0, 5],
    [1, 6],
    [2, 7],
    [3, 4],
  ];
  const flipped = [
    [1, 3],
    [5, 7],
    [1, 4],
    [2, 5],
    [3, 6],
    [0, 7],
  ];
  const n = plane.map((x) => BigInt(x * 4));
  const distance = (p) => dot(n, p) - n[3] * p[3];
  const pending = new Set(restored);
  for (let i = 0; i < 6; i++) {
    const [a, b] = (mask & (1 << i) ? flipped : defaults)[i].map((id) => vertices[id]);
    if (distance(a) * distance(b) >= 0n) continue;
    const hit = restored.find((id) => !normal(a, b, vertices[id]).some(Boolean));
    assert(pending.delete(hit), 'missing or duplicated diagonal crossing');
    assert.equal(distance(vertices[hit]), 0n);
  }
  assert.equal(pending.size, 0);
}
function verify(spec) {
  const r = section(spec);
  const volumes = expected(spec);
  assert.equal(r.parts.length, volumes.length);
  for (const [i, p] of r.parts.entries()) {
    assert.equal(p.volume[0] * volumes[i][1], p.volume[1] * volumes[i][0]);
    assert.equal(p.cap.length, Math.max(0, r.loop.length - 2));
    assert.deepEqual(new Set(p.cap.flat()), new Set(r.loop));
  }
  diagonalHits(spec, r);
  if (!r.loop.length) return r;
  assert.deepEqual(
    r.parts[1].cap,
    r.parts[0].cap.map(([a, b, c]) => [a, c, b]),
  );
  const collinear = r.loop.filter((id, i) => {
    const ids = [r.loop.at(i - 1), id, r.loop[(i + 1) % r.loop.length]];
    return !normal(...ids.map((j) => r.vertices[j])).some(Boolean);
  });
  assert.deepEqual(new Set(collinear), new Set(r.restored));
  // The intersection of a face diagonal is interior to one box face.
  // A true section corner belongs to at least two box faces.
  for (const id of r.loop) {
    const v = r.vertices[id];
    const walls = v
      .slice(0, 3)
      .filter((x, j) => spec.bounds.some((b) => x === BigInt(b[j]) * v[3]));
    assert.equal(walls.length === 1, r.restored.includes(id));
  }
  return r;
}

const mid = verify(cases[0]);
assert.deepEqual(mid, section(cases[0]));
assert.equal(mid.loop.length, 8);
assert.equal(mid.restored.length, 4);
assert.deepEqual(
  mid.parts.map((p) => p.volume),
  [
    [108n, 1n],
    [108n, 1n],
  ],
);
assert.deepEqual(
  mid.parts.map((p) => p.cap.length),
  [6, 6],
);
assert.equal(verify(cases[1]).loop.length, 12);
assert.equal(verify({ ...cases[1], mask: 15 }).loop.length, 6);
assert.equal(verify(cases[4]).restored.length, 0);
assert.deepEqual(verify(cases[3]).parts[1].volume, [9n, 2n]);
assert.throws(
  () =>
    section({
      ...cases[0],
      bounds: [
        [0, 0, 0],
        [1, 1, 0],
      ],
    }),
  /box/,
);
assert.throws(() => section({ ...cases[0], plane: [0, 0, 0, 1] }), /normal/);

// Drop the collinear vertices and cap the same square with two triangles.
// Its volume still agrees, yet the directed triangle edges no longer pair.
const [a, b, c, d] = mid.loop.filter((i) => !mid.restored.includes(i));
const broken = [...mid.parts[0].skin, [a, b, c], [a, c, d]];
const edges = new Map();
for (const t of broken)
  for (const [x, y] of cycle(t)) {
    const k = key(x, y);
    edges.set(k, (edges.get(k) ?? 0) + 1);
  }
assert.equal([...edges.values()].filter((n) => n === 1).length, 12);
assert(mid.vertices.every((p) => p[3] === 1n));
const sixVolume = broken.reduce((s, t) => {
  const [u, v, w] = t.map((i) => mid.vertices[i]);
  return s + dot(u, cross(v, w));
}, 0n);
assert.equal(sixVolume, 648n);
assert.throws(() => auditShell(mid.vertices, broken), /open edge/);

const rows = [];
for (const item of cases) {
  const r = verify(item);
  assert.equal(r.loop.length - r.restored.length, item.corners, item.name);
  assert.equal(r.float.ok, item.name !== 'Float32 collapse');
  rows.push({
    name: item.name,
    loop: r.loop.length,
    restored: r.restored.length,
    cap: r.parts[0].cap.length,
    volumes: r.parts.map((p) => p.volume.join('/')).join(' + '),
  });
}
console.table(rows);
let collinearStart = 0;
for (const item of cases.slice(0, 5))
  for (let mask = 0; mask < 64; mask++) {
    const r = verify({ ...item, mask });
    assert.equal(r.loop.length - r.restored.length, item.corners);
    if (r.restored.includes(r.loop[1])) collinearStart++;
  }
assert.equal(collinearStart, 128);
console.log('320 diagonal choices passed, including', collinearStart, 'collinear starts.');
let slider = 0;
let rejected = 0;
for (const item of cases)
  for (const mask of [item.mask ?? 0, (item.mask ?? 0) ^ 63])
    for (let i = -48; i <= 48; i++) {
      const r = verify({ ...moved(item, i / 4), mask });
      slider++;
      if (!r.float.ok) {
        assert.equal(item.name, 'Float32 collapse');
        assert.equal(r.float.issue, 'Float32 vertex collapse');
        assert.equal(auditLocal(r).maxPartError, 0);
        rejected++;
      }
    }
assert.equal(rejected, 6);
console.log(slider, 'slider positions passed exact checks,', rejected, 'Float32 rejections.');
let seed = 731;
function rand(n) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return Math.floor((seed * n) / 4294967296);
}
let worst = 0;
let changed = 0;
for (let trial = 0; trial < 250; trial++) {
  const lo = [-1 - rand(6), -1 - rand(6), -1 - rand(6)];
  const hi = [1 + rand(6), 1 + rand(6), 1 + rand(6)];
  const spec = {
    bounds: [lo, hi],
    plane: [1 + rand(6), rand(11) - 5, rand(11) - 5, rand(11) - 5],
    mask: rand(64),
  };
  const r = verify(spec);
  const other = verify({ ...spec, mask: spec.mask ^ 63, plane: spec.plane.map((v) => -v) });
  assert.deepEqual(
    r.parts.map((p) => p.volume),
    other.parts.map((p) => p.volume).reverse(),
  );
  for (const m of [r, other]) {
    assert(m.float.ok, m.float.issue);
    assert.equal(m.float.relativeError, 0);
    if (m.float.maxPartError > 0) changed++;
    worst = Math.max(worst, m.float.maxPartError);
  }
}
assert(worst > 0 && worst < 1e-5);
console.log(
  '250 paired boxes passed the volume oracle. Total drift zero.',
  changed,
  'of 500 had individual volume drift. Worst relative part drift',
  worst,
);
