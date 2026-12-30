import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { variants } from './engine.mjs';
import { cases } from './fixtures.mjs';

const file = (name) => new URL(name, import.meta.url);
const read = (name) => JSON.parse(readFileSync(file(name)));
const runs = read('timings.json');
const checks = read('checks.json');
assert.deepEqual(runs.failures, checks.failures);
const numeric = (x) => x.toFixed(x < 1 ? 3 : 2);
const lines = [
  '# Preparation benchmark',
  '',
  `Node ${runs.node} on ${runs.cpu}, ${runs.os.join(' ')}. ${runs.warmup} warm-up builds followed by ${runs.rounds} measurements per variant and model.`,
  '',
  'All stage times are in milliseconds. Retained sampling is in microseconds per update. Each timing is an independent median. The range in brackets gives the third and eighth ordered values of ten. Wins count rounds with a shorter total than the stock build.',
  '',
  'Change is the median of ten within-round ratios to stock, expressed as a percentage. Negative values mean less elapsed time. This pairing limits the influence of drift across rounds.',
  '',
  'See [method and interpretation](README.md), [raw samples](timings.json) and [numeric comparison](checks.json). A dagger marks a rejected result on that workload.',
  '',
];
assert.equal(runs.rounds, 10);
const names = {
  tree: 'Recursive tree',
  knots: 'Knots, 4,000 steps',
  shortKnots: 'Knots, 2,000 steps',
  kustvind: 'Kustvind',
  vehicle: 'Live vehicle',
  oak: 'Field Oak',
};
for (const [name, work] of Object.entries(cases)) {
  const w = runs.workloads[name];
  assert.ok(w, name);
  assert.equal(w.sha256, createHash('sha256').update(JSON.stringify(work)).digest('hex'));
  assert.equal(w.rounds.length, runs.rounds);
  const c = checks.results[name];
  assert.equal(c.triangles, w.triangles);
  lines.push(
    `## ${names[name]}`,
    '',
    `${c.commands.toLocaleString('en-US')} commands, ${c.triangles.toLocaleString('en-US')} triangles, ${c.bones} bone slot${c.bones === 1 ? '' : 's'} including identity.`,
    '',
    '| Variant | Prepare | Evaluate | Plan + mesh | Total [range] | Change | Wins | Sample [range] | Change |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |',
  );
  for (const key of variants) {
    const summary = w.summary[key];
    const slots = w.rounds.map((r) => Object.keys(r).indexOf(key)).sort();
    assert.deepEqual(slots, [0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
    for (const [metric, stats] of Object.entries(summary)) {
      const sorted = w.rounds.map((r) => r[key][metric]).sort((a, b) => a - b);
      assert.ok(sorted.every((v) => Number.isFinite(v) && v >= 0));
      assert.deepEqual(stats, [sorted[2], (sorted[4] + sorted[5]) / 2, sorted[7]]);
    }
    const show = ([a, b, d]) => `${numeric(b)} [${numeric(a)}–${numeric(d)}]`;
    const delta = (metric) => {
      if (key === 'stock' || !summary[metric]) return '—';
      const ratios = w.rounds.map((r) => r[key][metric] / r.stock[metric]).sort((a, b) => a - b);
      return `${(50 * (ratios[4] + ratios[5]) - 100).toFixed(1)}%`;
    };
    const wins = w.rounds.filter((r) => r[key].total < r.stock.total).length;
    const failed = runs.failures.some((r) => r.name === name && r.key === key);
    const cells = [
      key + (failed ? ' †' : ''),
      ...['prep', 'eval', 'geometry'].map((k) => numeric(summary[k][1])),
      show(summary.total),
      delta('total'),
      key === 'stock' ? '—' : wins,
      summary.sampleUs ? show(summary.sampleUs) : '—',
      delta('sampleUs'),
    ];
    lines.push(`| ${cells.join(' | ')} |`);
  }
  lines.push(
    '',
    '| Variant | Rotations prepared | Axis-angle calls during evaluation | Transform dispatches | Changed stream numbers | Changed buffer numbers | Changed pose numbers |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
  );
  for (const key of variants) {
    const v = c[key];
    const cells = [
      key,
      v.preparation.trigPairs,
      v.evaluation.trigPairs,
      v.evaluation.dispatch,
      ...['stream', 'buffers', 'shots'].map((k) => v[k]?.changed ?? '—'),
    ];
    lines.push(`| ${cells.join(' | ')} |`);
  }
  lines.push('');
}
writeFileSync(file('measurements.md'), `${lines.join('\n')}\n`);
console.log('[TRP-S003] hashes, repetitions, order and statistics verified');

for (const path of ['replay-pilot.json', 'replay.json']) {
  const replays = read(path);
  for (const [model, samples] of [
    ['vehicle', 384],
    ['kustvind', 96],
  ]) {
    const run = replays[model];
    const { counts, rows, summary } = run;
    assert.equal(run.samples, samples);
    assert.equal(rows.length, 10);
    assert.equal(counts.ordered.nodes, counts.reuse.nodes);
    assert.equal(counts.ordered.outputs, counts.reuse.outputs);
    assert.ok(counts.ordered.clones > counts.reuse.clones);
    const median = (get) => {
      const values = rows.map(get).sort((a, b) => a - b);
      assert.ok(values.every((x) => Number.isFinite(x) && x >= 0));
      return (values[4] + values[5]) / 2;
    };
    for (const k of ['stock', 'ordered', 'reuse']) {
      const value = summary[k];
      const slots = rows.map((row) => Object.keys(row).indexOf(k));
      assert.equal(
        slots.reduce((a, b) => a + b),
        10,
      );
      assert.equal(
        rows.filter((r) => Object.keys(r).indexOf(k) < Object.keys(r).indexOf('stock')).length,
        k === 'stock' ? 0 : 5,
      );
      assert.equal(
        value.setupUs,
        median((r) => r[k].setupUs),
      );
      assert.equal(
        value.sampleUs,
        median((r) => r[k].sampleUs),
      );
      assert.equal(value.pairedChange, median((r) => r[k].sampleUs / r.stock.sampleUs) - 1);
      assert.equal(value.wins, rows.filter((r) => r[k].sampleUs < r.stock.sampleUs).length);
    }
  }
  console.log('[TRP-S004] replay order and statistics verified', path);
}
