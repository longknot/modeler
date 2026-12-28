import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const dir = process.argv[2];
assert(dir, 'Pass a directory with plain.json, stages.json and cpu.json and profiles');
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const [plain, stages, cpu] = ['plain', 'stages', 'cpu'].map((name) => read(`${name}.json`));
const avg = (values) => values.reduce((a, b) => a + b, 0) / values.length;
const pct = (x, n) => `${((100 * x) / n).toFixed(2)}%`;
const ms = (x) => x.toFixed(1);
const table = (header, rows, blankAfter = true) => {
  console.log(`| ${header.join(' | ')} |`);
  console.log(`|${header.map(() => ' --- ').join('|')}|`);
  for (const row of rows) console.log(`| ${row.join(' | ')} |`);
  if (blankAfter) console.log();
};
console.log('# Solid compilation profile\n');
console.log([plain.path, plain.node, ...plain.host].join(' · '));
console.log();
console.log('GLB SHA-256', plain.runs[0].sha256);
console.log();
const modes = [plain, stages, cpu];
for (const mode of modes) {
  assert.equal(mode.sourceHash, plain.sourceHash);
  for (const r of mode.runs) assert.equal(r.sha256, plain.runs[0].sha256);
}
table(
  ['Mode', 'Elapsed per run (ms)', 'Mean (ms)', 'Mean process CPU (ms)'],
  modes.map(({ mode, runs }) => [
    mode,
    runs.map((r) => ms(r.elapsedMs)).join(', '),
    ms(avg(runs.map((r) => r.elapsedMs))),
    ms(avg(runs.map((r) => r.cpuMs))),
  ]),
);
const baseline = stages.runs[0].stages;
assert(baseline.length, 'Expected an MDG scene with solid operations');
const counts = (list) => JSON.stringify(list, (k, v) => (k === 'ms' ? undefined : v));
for (const run of stages.runs)
  assert.equal(counts(run.stages), counts(baseline), 'Stage counts changed');
const total = avg(stages.runs.map((r) => r.elapsedMs));
const mean = (i, get) => avg(stages.runs.map((r) => get(r.stages[i])));
const sum = (values) => values.reduce((a, b) => a + b, 0);
const checks = (s) => sum(s.audits.map((a) => a.ms));
const pairs = (s) => s.audits.flatMap((a) => Object.values(a.pairs));
const pairTime = (s) => sum(pairs(s).map((bin) => bin.ms));
const pairCount = (s) => sum(pairs(s).map((bin) => bin.count));
const rowName = (s) => `${s.label} / ${s.name}`;
console.log('## Mean stage times\n');
console.log('Boundary includes pair tests. All times in milliseconds.\n');
table(
  [
    'Stage',
    'Output faces',
    'Total',
    'Share',
    'Boundary',
    'Pair tests',
    'Pairs',
    'Outside boundary',
  ],
  baseline.map((s, i) => {
    const t = mean(i, (x) => x.ms);
    return [
      rowName(s),
      s.faces,
      ms(t),
      pct(t, total),
      ms(mean(i, checks)),
      ms(mean(i, pairTime)),
      pairCount(s),
      ms(t - mean(i, checks)),
    ];
  }),
);
console.log(
  'Outside measured stages',
  ms(total - sum(baseline.map((_, i) => mean(i, (s) => s.ms)))),
  'ms.\n',
);
console.log('## Operation details\n');
for (const [i, s] of baseline.entries()) {
  if (s.candidates !== undefined)
    console.log(
      s.label,
      s.candidates,
      'cross-operand candidates,',
      s.cuts ?? 0,
      'nonempty noncoplanar intersections.\n',
    );
  if (Object.keys(s.timers).length)
    table(
      ['Stage', 'Timer', 'Calls', 'Mean total ms'],
      Object.entries(s.timers).map(([k, b]) => [
        s.label,
        k,
        b.count,
        ms(mean(i, (x) => x.timers[k].ms)),
      ]),
    );
}
console.log('## Geometry entering validation\n');
table(
  ['Stage', 'Vertices', 'Triangles', 'Weight bits (median / p95 / max)'],
  baseline.flatMap((s) =>
    s.audits.map((a) => [s.label, a.vertices, a.faces, a.weightBits.join(' / ')]),
  ),
);
console.log('## Same-boundary checks\n');
console.log(
  'Shared pairs were resolved by adjacency. Of the remaining pairs, horizontal pairs lie on a common plane parallel to XY and coplanar groups the other common planes. The suffix counts shared indexed vertices. Values show pairs per compilation and mean milliseconds.\n',
);
const bins = [
  ...new Set(baseline.flatMap((s) => s.audits.flatMap((a) => Object.keys(a.pairs)))),
].sort();
table(
  ['Contact', ...baseline.map((s) => s.label), 'Total'],
  bins.map((k) => {
    const counts = baseline.map((s) => sum(s.audits.map((a) => a.pairs[k]?.count ?? 0)));
    const times = baseline.map((_, i) =>
      mean(i, (s) => sum(s.audits.map((a) => a.pairs[k]?.ms ?? 0))),
    );
    return [
      k,
      ...counts.map((n, i) => `${n} / ${ms(times[i])}`),
      `${sum(counts)} / ${ms(sum(times))}`,
    ];
  }),
);
const pairTotals = baseline.map((_, i) => mean(i, pairTime));
function horizontalTime(s) {
  return sum(
    s.audits.flatMap((a) =>
      Object.entries(a.pairs)
        .filter(([k]) => k.startsWith('horizontal-'))
        .map(([, v]) => v.ms),
    ),
  );
}
const horizontal = sum(baseline.map((_, i) => mean(i, horizontalTime)));
const boundary = sum(baseline.map((_, i) => mean(i, checks)));
table(
  ['Included work', 'Mean ms', 'Share of stage run'],
  [
    ['All boundary checks', ms(boundary), pct(boundary, total)],
    ['All pair tests', ms(sum(pairTotals)), pct(sum(pairTotals), total)],
    ['Horizontal pairs on the general path', ms(horizontal), pct(horizontal, total)],
  ],
);
console.log('## Time per instrumented run (ms)\n');
table(
  ['Total', ...baseline.map((s) => s.label), 'Boundary', 'Pair tests', 'Horizontal pairs'],
  stages.runs.map((r) =>
    [
      r.elapsedMs,
      ...r.stages.map((s) => s.ms),
      ...[checks, pairTime, horizontalTime].map((get) => sum(r.stages.map(get))),
    ].map(ms),
  ),
);
console.log('## V8 CPU samples\n');
const frames = new Map();
const costs = new Map();
let samples = 0;
let weight = 0;
for (let i = 1; i <= cpu.runs.length; i++) {
  const p = read(`cpu-${i}.cpuprofile`);
  assert.equal(p.samples.length, p.timeDeltas.length);
  const ids = new Map();
  const parents = new Map();
  for (const n of p.nodes) {
    const f = n.callFrame;
    const key = `${f.functionName || '(anonymous)'} ${f.url.split('/').at(-1)}`;
    if (!frames.has(key)) frames.set(key, { key, self: 0, tree: 0 });
    ids.set(n.id, frames.get(key));
    for (const c of n.children ?? []) parents.set(c, n.id);
  }
  for (const [j, id] of p.samples.entries()) {
    const dt = p.timeDeltas[j];
    samples++;
    weight += dt;
    ids.get(id).self += dt;
    const path = new Set();
    for (let n = id; n !== undefined; n = parents.get(n)) path.add(ids.get(n));
    const names = new Set();
    for (const f of path) {
      f.tree += dt;
      names.add(f.key);
    }
    if (names.has('checkPair boundary.ts')) {
      const area =
        ['meet', 'covers', 'side'].find((fn) => names.has(`${fn} exact.ts`)) ?? 'Other or inlined';
      costs.set(area, (costs.get(area) ?? 0) + dt);
    }
  }
}
console.log(
  samples,
  'samples weighted by elapsed interval. Inclusive values overlap. Inlining can omit caller frames, so use the timers for stage totals.\n',
);
const entries = [...frames.values()].sort((a, b) => b.self - a.self);
table(
  ['Function and module', 'Self', 'Inclusive'],
  entries
    .filter(
      (f, i) =>
        i < 20 ||
        /^(boundary|winding|balanced|gcd|subdivide|inside|checkPair|audit|solidBuffers|combineSolids|prepareSolid) /.test(
          f.key,
        ),
    )
    .map((f) => [f.key, pct(f.self, weight), pct(f.tree, weight)]),
);

table(
  ['Sampled path under checkPair', 'Share of all samples by time'],
  [...costs].map(([k, v]) => [k, pct(v, weight)]),
  false,
);
