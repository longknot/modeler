import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { cases } from './cases.mjs';

const rows = readFileSync(0, 'utf8')
  .trim()
  .split('\n')
  .map((line) => JSON.parse(line));
assert.deepEqual(
  rows.map(({ id, pose }) => [id, pose]),
  cases.map(({ id, pose }) => [id, pose]),
  'Expected the complete sweep in case order',
);
const ops = ['intersection', 'union', 'ab', 'ba'];
const families = new Map();
const diagnostics = new Map();
function label(d) {
  const key = `${d.code} · ${d.message}`;
  if (!diagnostics.has(key)) diagnostics.set(key, { id: `D${diagnostics.size + 1}`, count: 0 });
  const entry = diagnostics.get(key);
  entry.count++;
  return entry.id;
}
for (const row of rows) {
  const pair = row.id.split('/')[0];
  if (!families.has(pair)) families.set(pair, []);
  families.get(pair).push(row);
  if (row.preparation) {
    row.cells = ops.map(() => '—');
    row.checks = ['—', '—', '—'];
    row.note = row.preparation.map((d) => (d ? label(d[0]) : 'ok')).join(' / ');
    continue;
  }
  row.cells = ops.map((op) => {
    const r = row.results[op];
    if (r.construction) return label(r.construction);
    const retry = { none: '', 'no-swap': '?', swapped: '*' }[r.retry];
    assert(retry !== undefined);
    if (!r.conversion) assert(Number.isInteger(r.emitted));
    return (r.conversion ? label(r.conversion) : String(r.emitted)) + retry;
  });
  row.checks = ops.slice(1).map((op) => {
    const v = row.identities[op];
    assert([true, false, null].includes(v));
    return v === null ? '—' : v ? '✓' : 'FAIL';
  });
}
function table(header, data) {
  console.log(
    [header, header.map(() => '---'), ...data].map((line) => `| ${line.join(' | ')} |`).join('\n'),
  );
}
const results = (group) => group.flatMap((r) => Object.values(r.results ?? {}));
function stats([pair, group]) {
  const all = results(group);
  const built = all.filter((r) => !r.construction);
  const repaired = built.filter((r) => r.retry === 'swapped' && !r.conversion);
  const ok = built.filter((r) => !r.conversion);
  const checks = group.flatMap((r) => r.checks);
  return [
    pair,
    group.filter((r) => !r.preparation).length,
    all.length,
    all.length - built.length,
    built.filter((r) => r.retry !== 'none').length,
    repaired.length,
    built.length - ok.length,
    ok.length,
    group.filter(
      (r) => r.results && Object.values(r.results).every((r) => !r.construction && !r.conversion),
    ).length,
    ...['✓', 'FAIL', '—'].map((token) => checks.filter((c) => c === token).length),
  ];
}
console.log(
  '# Solid placement results\n\nSee [method and replay instructions](README.md). Each pair has 20 placements. Prepared and All four count placements. Attempts through Emitted count operations. The final three columns count exact identities.\n',
);
table(
  [
    'Pair',
    'Prepared',
    'Attempts',
    'Build rejected',
    'Retry calls',
    'Recovered',
    'Buffer rejected',
    'Emitted',
    'All four',
    'Pass',
    'Fail',
    'Unavailable',
  ],
  [...families, ['Total', rows]].map(stats),
);
console.log(
  '\n## Conversion outcomes\n\nOnly operations that built an exact result reached this stage.\n',
);
const built = results(rows).filter((r) => !r.construction);
table(
  ['Repair path', 'Accepted', 'Rejected'],
  [
    ['none', 'No repair call'],
    ['no-swap', 'No eligible swap'],
    ['swapped', 'New diagonals proposed'],
  ].map(([key, title]) => {
    const attempts = built.filter((r) => r.retry === key);
    const failures = attempts.filter((r) => r.conversion).length;
    return [title, attempts.length - failures, failures];
  }),
);
console.log('\n## Diagnostics\n\nEach rejection is counted once at the stage that reported it.\n');
table(
  ['ID', 'Count', 'Diagnostic'],
  Array.from(diagnostics, ([text, { id, count }]) => [id, count, text]),
);
console.log(
  '\n## Timings\n\nMedian / p95 in milliseconds, nearest rank, one serial run. Preparation includes both inputs. Each other column counts calls to that stage, including rejections. Volume measures the first read of each exact output.\n',
);
function timing(items, key) {
  const times = items
    .map((r) => r[key])
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  return times.length
    ? [0.5, 0.95].map((p) => times[Math.ceil(p * times.length) - 1]).join(' / ')
    : '—';
}
table(
  ['Pair', 'Prepare', 'Build', 'Volume', 'Buffer'],
  Array.from(families, ([pair, group]) => [
    pair,
    timing(group, 'prepareMs'),
    ...['buildMs', 'volumeMs', 'bufferMs'].map((k) => timing(results(group), k)),
  ]),
);
console.log('\n### Slowest exact construction calls\n');
const calls = rows.flatMap((row) =>
  Object.entries(row.results ?? {}).map(([op, r]) => [
    row.id,
    op,
    r.buildMs,
    r.construction?.message ?? r.faces,
  ]),
);
table(
  ['Case', 'Operation', 'Build (ms)', 'Exact triangles or diagnostic'],
  calls.sort((a, b) => b[2] - a[2]).slice(0, 5),
);
console.log(
  '\n## Placement matrix\n\nNumbers count emitted triangles. Zero is a valid empty result. Diagnostic IDs identify rejections. A suffix of `*` means a diagonal swap was proposed and `?` means the repair found no swap. An unsuffixed result never called repair. The checks are for union, A−B and B−A respectively. A dash means unavailable.\n',
);
table(
  ['Case', 'Transform B', 'A ∩ B', 'A ∪ B', 'A−B', 'B−A', 'Checks'],
  rows.map((r) => [
    `\`${r.id}\``,
    r.pose ? `\`${r.pose}\`` : 'identity',
    ...r.cells.map((c) => `\`${c}\``),
    r.note ? `Preparation A / B = ${r.note}` : r.checks.join(' '),
  ]),
);
