import assert from 'node:assert/strict';
import { load } from './bundle.mjs';
import { examples, scene, trace } from './fixtures.mjs';

const api = await load();
const variants = ['bands', 'sweep'];
const stats = Object.fromEntries(
  variants.map((m) => [m, { group: 0, vertices: 0, exact: 0, mesh: 0 }]),
);
const near = (x, y) => assert(Math.abs(x - y) < 1e-8 * Math.max(1, Math.abs(y)), `${x} vs ${y}`);
function area(profile) {
  let total = 0;
  for (const [index, c] of profile.contours.entries()) {
    let sum = 0;
    for (const [i, p] of c.points.entries()) {
      const [x, y] = p.position;
      const [u, v] = c.points[(i + 1) % c.points.length].position;
      sum += x * v - u * y;
      assert(p.normal.every(Number.isFinite));
    }
    assert.equal(sum > 0, profile.polygonStarts.includes(index));
    total += sum / 2;
  }
  return total;
}
function contains(p, x, y) {
  let inside = false;
  for (const { points } of p.contours) {
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const [a, b] = points[i].position;
      const [c, d] = points[j].position;
      if (b > y !== d > y && x < a + ((c - a) * (y - b)) / (d - b)) inside = !inside;
    }
  }
  return inside;
}

function checkMesh(mesh, profile) {
  const pos = mesh.positions;
  let lower = 0;
  let upper = 0;
  for (let i = 0; i < pos.length; i += 12) {
    if (pos[i + 2] !== pos[i + 6] || pos[i + 2] !== pos[i + 10]) continue;
    const value =
      Math.abs(
        (pos[i + 4] - pos[i]) * (pos[i + 9] - pos[i + 1]) -
          (pos[i + 5] - pos[i + 1]) * (pos[i + 8] - pos[i]),
      ) / 2;
    if (pos[i + 2] === 0) lower += value;
    else upper += value;
  }
  const expected = profile.cap ? area(profile) : 0;
  assert(
    Math.abs(lower - expected) < 1e-5 && Math.abs(upper - expected) < 1e-5,
    `caps ${lower}, ${upper} vs ${expected}`,
  );
}
function compareProfiles(p, ref) {
  near(area(p), area(ref));
  assert.equal(p.cap, ref.cap);
  // Off-grid samples avoid lying exactly on the regular fixture boundaries.
  for (let i = -16; i <= 16; i++)
    for (let j = -12; j <= 12; j++) {
      const x = (i + 0.26737) / 5;
      const y = (j + 0.12987) / 4;
      assert.equal(contains(p, x, y), contains(ref, x, y), `at ${x} ${y}`);
    }
}
function grouping(p) {
  return p.polygonStarts
    .map((start, i) => (p.polygonStarts[i + 1] ?? p.contours.length) - start)
    .sort((a, b) => a - b)
    .join('/');
}
function vertices(p) {
  return p.contours.reduce((n, c) => n + c.points.length, 0);
}

const drills = [];
for (const [name, source] of examples) {
  const job = api.prepare(source);
  const production = api.production(job);
  const baseline = api.run(job, 'sequential');
  assert.deepEqual(baseline, production.lineProfiles.RESULT, name);
  const referenceMesh = api.mesh(production, baseline);
  checkMesh(referenceMesh, baseline);
  if (name.endsWith('drills')) drills.push({ baseline, referenceMesh });
  for (const m of variants) {
    const t = trace();
    const p = api.run(job, m, t);
    assert.deepEqual(p, api.run(job, m), name);
    compareProfiles(p, baseline);
    const mesh = api.mesh(production, p);
    checkMesh(mesh, p);
    const summary = stats[m];
    if (grouping(p) === grouping(baseline)) summary.group++;
    if (vertices(p) === vertices(baseline)) summary.vertices++;
    if (JSON.stringify(p) === JSON.stringify(baseline)) summary.exact++;
    if (
      mesh.positions.length === referenceMesh.positions.length &&
      ['positions', 'normals', 'weights', 'colors', 'bones'].every((k) =>
        Buffer.from(mesh[k].buffer).equals(Buffer.from(referenceMesh[k].buffer)),
      )
    )
      summary.mesh++;
    if (grouping(p) !== grouping(baseline) || vertices(p) !== vertices(baseline))
      console.log(
        name,
        m,
        'rings/vertices',
        grouping(p),
        vertices(p),
        'reference',
        grouping(baseline),
        vertices(baseline),
      );
    if (name === 'Empty cap') assert.equal(p.cap, false);
    if (name === 'Point contact') assert.equal(p.polygonStarts.length, 2);
    if (name === 'Hole and island') assert.equal(grouping(p), '1/2');
    if (name === 'Repeated source') assert.equal(p.contours.length, 0);
    if (name === 'Nested drills') assert.equal(grouping(p), '13');
    assert(t.edges.length > 0);
  }
}
assert.equal(drills.length, 2);
assert.deepEqual(drills[0], drills[1], 'The nested and variadic drill fixtures should match');
console.log(examples.length, 'MDG cases. Matches against the original', stats);

// Independent, exact unit-cell oracle for integer rectangles. Includes
// coincident cuts, common endpoints, reversed inputs and disconnected pieces.
let seed = 0x5ca11;
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
function profile(points, cap = true) {
  return {
    closed: true,
    cap,
    points: points.map(([x, y]) => ({
      position: [x, y, 0],
      normal: [0, 0, 1],
      color: [0, 0, 0, 0],
      weight: [0, 0, 0, 0],
    })),
  };
}
const operations = [
  [
    { name: 'U', op: 'union', operands: ['A', 'B'] },
    { name: 'I', op: 'intersect', operands: ['C', 'D'] },
    { name: 'RESULT', op: 'difference', operands: ['U', 'I'] },
  ],
  [{ name: 'RESULT', op: 'xor', operands: ['A', 'B', 'C', 'D'] }],
  [
    { name: 'U', op: 'union', operands: ['A', 'B'] },
    { name: 'RESULT', op: 'difference', operands: ['U', 'C', 'D'] },
  ],
  [
    { name: 'X', op: 'xor', operands: ['A', 'B'] },
    { name: 'RESULT', op: 'intersect', operands: ['X', 'C', 'D'] },
  ],
];
const predicates = [
  (a, b, c, d) => (a || b) && !(c && d),
  (a, b, c, d) => ((a !== b) !== c) !== d,
  (a, b, c, d) => (a || b) && !c && !d,
  (a, b, c, d) => a !== b && c && d,
];
const plans = operations.map((ops) => api.plan(ops));
for (let i = 0; i < 400; i++) {
  const k = i % plans.length;
  const boxes = Array.from({ length: 4 }, () => [
    Math.floor(rand() * 6),
    Math.floor(rand() * 6),
    1 + Math.floor(rand() * 5),
    1 + Math.floor(rand() * 5),
  ]);
  const profiles = boxes.map(([x, y, w, h]) => {
    const corners = [
      [x, y],
      [x + w, y],
      [x + w, y + h],
      [x, y + h],
    ];
    return profile(rand() > 0.5 ? corners : corners.reverse(), rand() > 0.5);
  });
  const job = { profiles, graph: plans[k] };
  const results = api.methods.map((m) => api.run(job, m));
  let cells = 0;
  for (let x = 0; x < 10; x++)
    for (let y = 0; y < 10; y++) {
      const want = predicates[k](
        ...boxes.map(([u, v, w, h]) => x >= u && x < u + w && y >= v && y < v + h),
      );
      if (want) cells++;
      for (const p of results)
        assert.equal(contains(p, x + 0.5, y + 0.5), want, `case ${i} (${x},${y})`);
    }
  for (const p of results) {
    near(area(p), cells);
    assert.equal(p.cap, results[0].cap);
  }
}
console.log('400 integer cases verified against 40,000 exact cells per method.');
for (let i = 0; i < 120; i++) {
  const profiles = Array.from({ length: 4 }, () => {
    const x = rand() * 2 - 1;
    const y = rand() * 2 - 1;
    const n = 3 + Math.floor(rand() * 14);
    return profile(
      Array.from({ length: n }, (_, j) => {
        const r = 0.62 + rand() * 0.65;
        const t = (2 * Math.PI * j) / n;
        return [x + r * Math.cos(t), y + r * Math.sin(t)];
      }),
    );
  });
  const job = { profiles, graph: plans[i % plans.length] };
  const ref = api.run(job, 'sequential');
  for (const method of variants) compareProfiles(api.run(job, method), ref);
}
console.log('120 seeded radial cases matched on sampled membership, area and CAP.');

const disk = '4100*{rz .08780487804878049} VERTEX {x 1} CLOSE';
const large = api.prepare(scene('intersect(union(A,B),A)', { A: `${disk} CAP`, B: `x 4 ${disk}` }));
assert.throws(() => api.production(large), /GEO-E005/);
assert.equal(vertices(api.run(large, 'unchecked')), 4100);
const t = trace();
assert.throws(() => api.run(large, 'sweep', t), /exceeds 8192/);
assert(t.fallback);
assert.throws(() => api.run(large, 'bands'), /8192 source edges/);
console.log(
  'Intermediate limit witness reproduced. Guarded sweep deferred to the original evaluator.',
);
const bad = profile([
  [0, 0],
  [3, 2],
  [0, 2],
  [2, 0],
]);
for (const method of api.methods)
  assert.throws(
    () => api.run({ profiles: [bad, bad, bad, bad], graph: plans[0] }, method),
    /Intersecting contours/,
  );
