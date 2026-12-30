import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { bundle } from './engine.mjs';
import { cases } from './fixtures.mjs';

const file = (name) => new URL(name, import.meta.url);
const { results } = JSON.parse(readFileSync(file('checks.json')));
const engines = {};
for (const key of ['stock', 'A', 'B', 'C']) {
  const trace = new Map();
  const api = await bundle(key, false, (triangle, command, dot) =>
    trace.set(triangle, { command, dot }),
  );
  engines[key] = (work) => {
    trace.clear();
    const scene = api.prepare(api.lower(work));
    const input = api.evaluate(scene);
    const { buffers } = api.build(scene, input);
    return { trace, positions: buffers.positions, commands: input.result.stream.commands };
  };
}

function flips(left, right) {
  const events = [];
  for (const [index, a] of left.trace) {
    const b = right.trace.get(index);
    assert.equal(a.command, b.command);
    if (a.dot < 0 === b.dot < 0) continue;
    const start = index * 12;
    const pos = left.positions.subarray(start, start + 12);
    const after = right.positions.subarray(start, start + 12);
    const swapped = pos.every((v, i) => v === after[i < 4 ? i : i < 8 ? i + 4 : i - 4]);
    events.push({
      index,
      profile: left.commands[a.command].profile,
      command: a.command,
      before: a.dot,
      after: b.dot,
      swapped,
    });
  }
  return events;
}
const events = flips(engines.stock(cases.kustvind), engines.C(cases.kustvind));
assert.deepEqual(
  events.map((x) => x.index),
  results.kustvind.C.reversed,
);
assert.ok(events.every((e) => e.swapped));
const report = {
  flipped: events.length,
  profiles: Object.fromEntries(
    Object.entries(Object.groupBy(events, (x) => x.profile)).map(([k, v]) => [k, v.length]),
  ),
  largestAbsoluteDot: Math.max(...events.flatMap((e) => [Math.abs(e.before), Math.abs(e.after)])),
  first: events[0],
};
console.log('[TRP-S002] Kustvind C', report);
// In exact arithmetic these default +Z profile normals are perpendicular
// to the side triangle normal. The sign of a rounding residual is observable.
function fixture(turn) {
  return {
    text: `startshape ROOT
rule ROOT { PART {ry 17} }
rule PART { STEM {ry ${turn} rz -29} }
rule STEM { MOVETO {} LINETO(SECTION) {z .005} }
rule SECTION { VERTEX {x -.009} VERTEX {x .012} VERTEX {y .155} CLOSE }`,
  };
}
let counterexample;
for (let turn = 1; turn <= 90; turn++) {
  const work = fixture(turn);
  const ref = engines.stock(work);
  assert.deepEqual(engines.A(work).positions, ref.positions);
  const samples = flips(ref, engines.B(work));
  if (samples.some((x) => x.swapped)) {
    counterexample = { ...work, samples };
    break;
  }
}
assert.ok(counterexample);
console.log('[TRP-S002] rotation folding stress case', counterexample);
writeFileSync(
  file('winding.json'),
  `${JSON.stringify({ report, events, counterexample }, null, 2)}\n`,
);
