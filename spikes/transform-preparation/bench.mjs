import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release } from 'node:os';
import { engines, variants } from './engine.mjs';
import { cases, poses } from './fixtures.mjs';

assert.ok(global.gc, 'Run node --expose-gc bench.mjs');
const file = (name) => new URL(name, import.meta.url);
const { results, failures } = JSON.parse(readFileSync(file('checks.json')));
const runners = await engines();
const out = {
  node: process.version,
  v8: process.versions.v8,
  os: [platform(), release()],
  cpu: cpus()[0].model,
  warmup: 2,
  rounds: 10,
  failures,
  workloads: {},
};
let sink = 0;
function measure(e, scene, updates) {
  const begin = performance.now();
  const executable = e.prepare(scene);
  const t1 = performance.now();
  const recorded = e.evaluate(executable);
  const t2 = performance.now();
  const product = e.build(executable, recorded);
  const t3 = performance.now();
  const triangles = product.buffers.bones.length / 3;
  sink += triangles + product.buffers.positions[0];
  const sample = product.plan.sample;
  const t4 = performance.now();
  for (const [t, patch] of updates) {
    const pose = sample(t, patch);
    sink += pose.bones.at(-1)[0] + (pose.anchors.at(-1)?.frame.position[0] ?? 0);
  }
  const elapsed = performance.now() - t4;
  return {
    triangles,
    prep: t1 - begin,
    eval: t2 - t1,
    geometry: t3 - t2,
    total: t3 - begin,
    ...(updates.length ? { sampleUs: (elapsed * 1000) / updates.length } : {}),
  };
}
// Rotate order and reverse the second block. Every variant occupies each
// position twice. No timings include bundle construction, parsing or GC setup.
function order(round) {
  const keys = round < 5 ? variants : [...variants].reverse();
  return [...keys.slice(round % 5), ...keys.slice(0, round % 5)];
}
function summarize(rows) {
  const summary = {};
  for (const k of Object.keys(rows[0])) {
    if (k === 'triangles') continue;
    const values = rows.map((r) => r[k]).sort((a, b) => a - b);
    summary[k] = [values[2], (values[4] + values[5]) / 2, values[7]];
  }
  return summary;
}
for (const [name, work] of Object.entries(cases)) {
  const scenes = Object.fromEntries(variants.map((k) => [k, runners[k].lower(work)]));
  const updates = poses(work, name === 'vehicle' ? 512 : name === 'kustvind' ? 128 : 0);
  const workload = {
    sha256: createHash('sha256').update(JSON.stringify(work)).digest('hex'),
    triangles: results[name].triangles,
    updates: updates.length,
    rounds: [],
    summary: {},
  };
  out.workloads[name] = workload;
  console.log(new Date().toISOString(), name);
  for (let i = -out.warmup; i < out.rounds; i++) {
    const row = {};
    for (const key of order(i < 0 ? i + out.warmup : i)) {
      global.gc();
      const m = measure(runners[key], scenes[key], updates);
      assert.equal(m.triangles, workload.triangles);
      row[key] = m;
    }
    if (i >= 0) workload.rounds.push(row);
    if (i === -2 || i === 4) console.log(name, i, Math.round(row.stock.total), 'ms stock');
  }
  for (const key of variants) workload.summary[key] = summarize(workload.rounds.map((r) => r[key]));
  console.log(
    '[TRP-S003]',
    name,
    variants.map((k) => workload.summary[k].total[1].toFixed(2)),
  );
  writeFileSync(file('timings.json'), `${JSON.stringify(out, null, 2)}\n`);
}
assert.ok(Number.isFinite(sink));
