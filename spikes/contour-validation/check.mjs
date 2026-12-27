import assert from 'node:assert/strict';
import { box, circle, contours, models, profiles } from './fixtures.mjs';
import { loadProbe } from './probe.mjs';
import { edgesOf, enumerate, inspect, methods } from './spatial.mjs';

const probe = await loadProbe('Probe');
const original = await loadProbe('Reference');
const current = await loadProbe('Current');
const engineFor = (name) => (name === 'current' ? current : name === 'all' ? original : probe);
const variants = methods.filter((name) => name !== 'all');
let seed = 0x11900300;
const random = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const int = (n) => Math.floor(random() * n);
let accepted = 0;
let rejected = 0;
function classify(method, input) {
  const engine = engineFor(method);
  engine.select(method);
  try {
    return engine
      .classifiedPolygons(input)
      .map((group) => group.map((r) => [r.winding, r.kind, r.points]));
  } catch (e) {
    if (
      !/^(Degenerate contour|Repeated contour vertex|Overlapping adjacent edges|Intersecting contours|Expected closed XY contour|Compound profile point limit 8192)$/.test(
        e.message,
      )
    )
      throw e;
    return null;
  }
}
function compare(input, expected) {
  const reference = classify('all', input);
  if (expected !== undefined) assert.equal(reference !== null, expected);
  if (reference) accepted++;
  else rejected++;
  for (const name of [...variants, 'current'])
    assert.deepEqual(classify(name, input), reference, `${name} sample ${accepted + rejected}`);
}

for (const { name, rings } of profiles()) {
  compare(contours(rings), true);
  const edges = edgesOf(rings);
  const auto = inspect('auto', edges);
  if (name === 'Diagonal slats') assert.ok(auto.fallback);
  if (name === 'Horizontal slats') assert.equal(auto.axis, 'Y');
  if (name === 'Vertical slats') assert.equal(auto.axis, 'X');
  if (name.startsWith('Circle')) assert.equal(auto.tests, edges.length);
  for (const m of variants) {
    const summary = inspect(m, edges);
    if (!summary.fallback) assert.ok(summary.refs <= 8 * edges.length);
    assert.equal(summary.tests, auto.tests);
    assert.ok(summary.tests <= summary.probes);
  }
}
const square = box(0, 0, 2, 2);
for (const [ok, rings] of [
  [true, [square, box(0.5, 0.5, 1, 1)]], // same winding
  [true, [square, box(0.5, 0.5, 1, 1).reverse(), box(0.8, 0.8, 0.2, 0.2)]],
  [
    true,
    [
      [
        [0, 0],
        [1, 0],
        [2, 0],
        [2, 2],
        [0, 2],
      ],
    ],
  ],
  [
    false,
    [
      [
        [0, 0],
        [2, 0],
        [1, 0],
        [2, 2],
        [0, 2],
      ],
    ],
  ],
  [
    false,
    [
      [
        [0, 0],
        [2, 0],
        [2, 2],
        [1, 0],
        [0, 2],
      ],
    ],
  ],
  [
    false,
    [
      [
        [0, 0],
        [3, 2],
        [0, 2],
        [2, 0],
      ],
    ],
  ],
  [false, [[...square, square[0]]]],
  [false, [square, box(2, 2, 1, 1)]],
  [false, [square, box(2, 0, 1, 1)]],
  [false, [square, box(1.5, 0.5, 1, 1)]],
  [false, [square, box(2 + 1e-11, 1, 0.25, 0.25)]],
  [true, [square, box(2 + 2e-10, 1, 0.25, 0.25)]],
  [false, [circle(8193)]],
])
  compare(contours(rings), ok);
compare([{ ...contours([square])[0], closed: false }], false);
const tilted = contours([square]);
tilted[0].points[0].position[2] = 0.01;
compare(tilted, false);

// Independent oracle for inclusive padded boxes. Check the complete set,
// including pairs after an early error, and explicitly forbid duplicates.
function candidateCheck(rings, bands) {
  const edges = edgesOf(rings);
  const expected = [];
  for (const [i, a] of edges.entries()) {
    for (let j = i + 1; j < edges.length; j++) {
      const b = edges[j];
      if (
        [0, 1].every(
          (d) =>
            Math.min(a.a[d], a.b[d]) - 1e-10 <= Math.max(b.a[d], b.b[d]) + 1e-10 &&
            Math.min(b.a[d], b.b[d]) - 1e-10 <= Math.max(a.a[d], a.b[d]) + 1e-10,
        )
      )
        expected.push(i * edges.length + j);
    }
  }
  const actual = [];
  current.visitContourPairs(edges, (i, j) => actual.push(i * edges.length + j));
  if (edges.length < 32) {
    // Production directly visits every pair below the index threshold.
    const all = [];
    for (let i = 0; i < edges.length; i++)
      for (let j = i + 1; j < edges.length; j++) all.push(i * edges.length + j);
    assert.deepEqual(actual, all);
  } else {
    assert.deepEqual(
      actual.sort((a, b) => a - b),
      expected,
    );
  }
  for (const m of variants) {
    const pairs = [];
    enumerate(m, edges, (i, j) => pairs.push(i * edges.length + j), bands);
    assert.deepEqual(
      pairs.sort((a, b) => a - b),
      expected,
      `${m} / ${bands} bands`,
    );
  }
}
for (let k = 0; k < 1200; k++) {
  const rings = Array.from({ length: 1 + int(4) }, (_, j) => {
    if (k % 3 === 0) return box(int(10), int(10), int(4) + 1, int(4) + 1);
    if (k % 3 === 1) return circle(3 + int(14), 0.3 + random(), j * 3, random());
    return Array.from({ length: 3 + int(10) }, () => [int(16) - 8, int(16) - 8]);
  });
  compare(contours(rings));
  candidateCheck(rings, [1, 2, 7, 32, 127][k % 5]);
}

for (const { name, source } of models) {
  const expected = original.compileGeometry(source);
  assert.ok(expected.ok, JSON.stringify(expected.diagnostics));
  assert.ok(expected.geometry.positions.length > 0);
  for (const m of [...variants, 'current']) {
    const engine = engineFor(m);
    engine.select(m);
    assert.deepEqual(engine.compileGeometry(source), expected, `${m} / ${name}`);
  }
}
for (const body of [
  'VERTEX {} VERTEX {x 3 y 2} VERTEX {y 2} VERTEX {x 2}',
  'VERTEX {} VERTEX {x 1} VERTEX {} VERTEX {y 1}',
]) {
  for (const m of [...methods, 'current']) {
    const engine = engineFor(m);
    engine.select(m);
    const result = engine.compileGeometry(`startshape S
rule S { MOVETO {} LINETO(P) {z 1} }
rule P { CONTOUR {${body} CLOSE} CAP }`);
    assert.equal(result.diagnostics[0]?.code, 'GEO-E005');
  }
}
console.log(
  `${accepted} accepted, ${rejected} rejected, 1,200 candidate sets, ${models.length} complete meshes and two GEO-E005 diagnostics agree for ${methods.join(', ')} and current production.`,
);
