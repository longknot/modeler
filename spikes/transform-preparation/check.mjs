import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { engines, variants } from './engine.mjs';
import { cases, poses } from './fixtures.mjs';

const runners = await engines(true);
const results = {};
const failures = [];
function winding(a, b) {
  const indices = [];
  for (let i = 0; i < a.length; i += 12) {
    let swap = true;
    let differs = false;
    for (let j = 0; j < 12; j++) {
      const other = j < 4 ? j : j < 8 ? j + 4 : j - 4;
      if (a[i + j] !== b[i + other]) swap = false;
      if (a[i + j] !== b[i + j]) differs = true;
    }
    if (swap && differs) indices.push(i / 12);
  }
  return indices;
}
function difference(a, b, exact) {
  let total = 0;
  let changed = 0;
  let maxAbs = 0;
  let maxScaled = 0;
  function compare(x, y) {
    if (typeof x === 'number') {
      total++;
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw Error('Nonfinite or missing value');
      if (!Object.is(x, y)) {
        changed++;
        const delta = Math.abs(x - y);
        maxAbs = Math.max(maxAbs, delta);
        maxScaled = Math.max(maxScaled, delta / Math.max(1, Math.abs(x), Math.abs(y)));
      }
    } else if (!x || typeof x !== 'object') assert.equal(x, y);
    else if (ArrayBuffer.isView(x) || Array.isArray(x)) {
      if (x.constructor !== y.constructor || x.length !== y.length)
        throw Error('Array shape changed');
      for (let i = 0; i < x.length; i++) compare(x[i], y[i]);
    } else {
      const keys = Object.keys(x);
      assert.deepEqual(keys, Object.keys(y));
      for (const k of keys) compare(x[k], y[k]);
    }
  }
  compare(a, b);
  if (exact) assert.equal(changed, 0);
  return { total, changed, maxAbs, maxScaled };
}
function run(engine, work) {
  const scene = engine.lower(work);
  const ir = JSON.stringify(scene);
  engine.reset();
  const prepared = engine.prepare(scene);
  assert.equal(JSON.stringify(scene), ir, 'input IR mutated');
  const preparation = engine.reset();
  const recorded = engine.evaluate(prepared);
  const evaluation = engine.reset();
  const built = engine.build(prepared, recorded);
  const build = engine.reset();
  const shots = poses(work, 5).map(([time, patch]) => built.plan.sample(time, patch));
  const playback = engine.reset();
  const repeat = built.plan.sample(...poses(work, 5)[0]);
  difference(shots[0], repeat, true);
  return {
    structure: {
      commands: recorded.result.stream.commands.length,
      triangles: built.buffers.bones.length / 3,
      bones: shots[0].bones.length,
    },
    counts: { preparation, evaluation, build, playback },
    stream: recorded.result.stream,
    buffers: built.buffers,
    shots,
    prepared,
  };
}
const barriers = {
  text: `startshape S
param live float Turn = 0 [-90,90]
rule S {
  F { ry 45 x 2 rx 23 z 3 s -.8 }
  ANCHOR["end"] { ry 35 rz 10 R .3 rx 12 ry $Turn rz -21 y 3 }
  7/7*{ry 110 rx 25 x 2 s .8} F {}
}
rule F { VERTEX {} VERTEX {x 1} VERTEX {y 1} }`,
};
const body = (engine) => engine.prepare(engine.lower(barriers)).rules[0].body.items;
const keys = (node) => node.body.items.map((v) => v.key);
assert.deepEqual(keys(body(runners.A)[0]), ['q', 'x', 'q', 'z', 's']);
assert.deepEqual(keys(body(runners.B)[0]), ['q', 'x', 'q', 'z', 's']);
assert.deepEqual(keys(body(runners.C)[0]), ['pose']);
assert.deepEqual(keys(body(runners.C)[1]), ['q', 'R', 'q', 'ry', 'pose']);
assert.deepEqual(keys(body(runners.B)[1]), ['q', 'R', 'q', 'ry', 'q', 'y']);
assert.equal(body(runners.C)[2].transforms.length, 1);
assert.equal(body(runners.C)[2].total, 1);
console.log('[TRP-S001] boundaries, source order, live operands and divided increments');
for (const [name, work] of Object.entries({ barriers, ...cases })) {
  const ref = run(runners.stock, work);
  const report = { ...ref.structure, stock: ref.counts };
  results[name] = report;
  for (const key of variants.slice(1)) {
    const c = run(runners[key], work);
    const exact = ['step', 'A'].includes(key);
    const row = { ...c.counts };
    report[key] = row;
    for (const field of ['stream', 'buffers', 'shots'])
      row[field] = difference(ref[field], c[field], exact);
    assert.deepEqual(ref.structure, c.structure);
    row.reversed = winding(ref.buffers.positions, c.buffers.positions);
    for (const field of ['stream', 'buffers', 'shots']) {
      if (row[field].maxScaled > 1e-5 || (field === 'buffers' && row.reversed.length))
        failures.push({
          name,
          key,
          field,
          maxScaled: row[field].maxScaled,
          reversed: row.reversed.length,
        });
    }
    if (name !== 'vehicle' && name !== 'barriers' && key !== 'step')
      assert.equal(c.counts.evaluation.trigPairs, 0);
  }
  console.log(
    '[TRP-S002]',
    name,
    ref.structure,
    'C buffer changes',
    report.C.buffers.changed,
    report.C.buffers.maxAbs,
  );
}
// A cancellation across an invocation boundary exposes operation regrouping.
const hostile = {
  text: 'startshape S\nrule S { CHILD { x 1 } }\nrule CHILD { ANCHOR["p"] { x 1e17 x -1e17 } }',
};
const cancellation = Object.fromEntries(
  variants.map((key) => [key, run(runners[key], hostile).shots[0].anchors[0].frame.position[0]]),
);
assert.deepEqual(cancellation, { stock: 0, step: 0, A: 0, B: 0, C: 1 });
console.log('[TRP-S002] cancellation', cancellation);
writeFileSync(
  new URL('checks.json', import.meta.url),
  `${JSON.stringify({ results, cancellation, failures }, null, 2)}\n`,
);

console.log('Rejected candidates', failures);
assert.deepEqual(failures, [], 'Candidate failed ordinary workload parity. See checks.json.');
