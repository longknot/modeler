import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { bundle } from './engine.mjs';
import { cases, poses } from './fixtures.mjs';

assert.ok(global.gc, 'Run node --expose-gc replay.mjs');
const names = ['stock', 'ordered', 'reuse'];
const apis = {};
for (const name of names) apis[name] = await bundle(name, false);
const output = {};
let sink = 0;
function measure(plan, updates) {
  global.gc();
  const t0 = performance.now();
  for (const [t, values] of updates) {
    const pose = plan.sample(t, values);
    sink += pose.bones.at(-1)[0] + (pose.anchors.at(-1)?.frame.position[0] ?? 0);
  }
  return ((performance.now() - t0) * 1000) / updates.length;
}
const middle = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return (sorted[4] + sorted[5]) / 2;
};
for (const name of ['vehicle', 'kustvind']) {
  const plans = {};
  const work = cases[name];
  for (const k of names) {
    const api = apis[k];
    const scene = api.lower(work);
    plans[k] = api.build(scene, api.evaluate(scene)).plan;
  }
  const inputs = poses(work, name === 'vehicle' ? 384 : 96).map(([time, map]) =>
    work.live ? [(time * 10) / 16, map] : [time, undefined],
  );
  const original = structuredClone(inputs);
  const counts = {};
  for (const k of names.slice(1)) {
    plans[k].schedule();
    counts[k] = plans[k].counts();
  }
  assert.ok(counts.reuse.clones < counts.ordered.clones);
  assert.equal(counts.reuse.nodes, counts.ordered.nodes);
  const frames = inputs.map((pair) => plans.stock.sample(...pair));
  for (const k of names.slice(1)) {
    const shots = inputs.map((pair) => plans[k].sample(...pair));
    for (let i = inputs.length - 1; i >= 0; i--) {
      assert.deepEqual(plans[k].sample(...inputs[i]), frames[i]);
      assert.deepEqual(shots[i], frames[i]);
    }
    assert.deepEqual(inputs, original);
  }
  console.log('[TRP-S004] exact forward/reverse and detached output', name, counts);
  const rows = [];
  for (let i = -2; i < 10; i++) {
    const order = names;
    // Alternate direction and rotate through the three starting positions.
    const j = i < 0 ? 0 : Math.floor(i / 2) % 3;
    const row = {};
    const rotated = [...order.slice(j), ...order.slice(0, j)];
    for (const k of i % 2 === 0 ? rotated : rotated.reverse()) {
      const plan = plans[k];
      const start = performance.now();
      if (k !== 'stock') plan.schedule();
      const setupUs = (performance.now() - start) * 1000;
      row[k] = { setupUs: k === 'stock' ? 0 : setupUs, sampleUs: measure(plan, inputs) };
    }
    if (i >= 0) rows.push(row);
  }
  const summary = {};
  for (const k of names)
    summary[k] = {
      setupUs: middle(rows.map((r) => r[k].setupUs)),
      sampleUs: middle(rows.map((r) => r[k].sampleUs)),
      pairedChange: middle(rows.map((r) => r[k].sampleUs / r.stock.sampleUs)) - 1,
      wins: rows.filter((r) => r[k].sampleUs < r.stock.sampleUs).length,
    };
  output[name] = { counts, samples: inputs.length, rows, summary };
  console.log(name, summary);
}
assert.ok(Number.isFinite(sink));
writeFileSync(new URL('replay.json', import.meta.url), `${JSON.stringify(output, null, 2)}\n`);
