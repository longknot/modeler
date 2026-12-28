// Count fresh turn evaluations separately from the uninstrumented ranks.mjs replay.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { exactPoint, triangle } from '../../src/geometry/solids/exact.ts';
import * as control from './subdivision-control.mjs';

assert.equal(control.modes[1], 'blocking', 'Pass --blocking to select the point-first baseline');
const { compileGeometry } = await import('../../src/index.ts');
control.ready();
const original = control.previous(() => control.subdivide);

async function variant(policy) {
  const path = new URL('../../src/geometry/solids/subdivision.ts', import.meta.url);
  let code = readFileSync(path, 'utf8');
  function edit(from, to) {
    assert(code.includes(from), from);
    code = code.replace(from, to);
  }
  // With a fixed policy the preference never changes.
  if (policy !== 'adaptive') {
    edit('let pointsFirst = true;', `const pointsFirst = ${policy === 'points'};`);
    edit('if (optional) pointsFirst = false;', '');
    edit('      pointsFirst = true;', '');
  }
  code = `export const totals = {}; function inc(k, v=1){ totals[k]=(totals[k]??0)+v; }\n${code}`;
  edit('lines[edge] ??=', 'inc("fresh"); lines[edge] ??=');
  // Only measure point work attributable to diagonals eventually blocked by crossings.
  edit(
    'if (optional && pointsFirst',
    'const start = totals.fresh ?? 0; if (optional && pointsFirst',
  );
  edit('const lo1 = Math.min', 'const spent = (totals.fresh ?? 0) - start; const lo1 = Math.min');
  edit('const edge = at(segments, k);', 'if(optional)inc("visited");const edge = at(segments, k);');
  edit(
    'turn(a, b, v) < 0) {',
    'turn(a, b, v) < 0) { if(optional){inc("blocked");inc("wastedPoints", spent);}',
  );
  edit(
    'return points.some((_, k) => between(a, b, k));',
    `
    const hit = points.some((_, k) => between(a,b,k));
    if(hit)inc("through");
    return hit;`,
  );
  edit('at(adjacency, a).add(b);', 'if(optional)inc("added");at(adjacency, a).add(b);');
  const url = `${path.href}?${policy}`;
  const hook = registerHooks({
    load(id, ctx, next) {
      if (id !== url) return next(id, ctx);
      return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(code) };
    },
  });
  try {
    return await import(url);
  } finally {
    hook.deregister();
  }
}

const variants = new Map();
for (const name of ['points', 'crossings', 'adaptive']) variants.set(name, await variant(name));
function compare(name, calls) {
  const expected = calls.map((args) => original(...args));
  for (const [policy, { subdivide, totals }] of variants) {
    for (const key of Object.keys(totals)) totals[key] = 0;
    assert.deepEqual(
      calls.map((args) => subdivide(...args)),
      expected,
    );
    console.log(name, policy, JSON.stringify(totals));
  }
}
for (const name of ['flange', 'manifold', 'shadows']) {
  const calls = control.capture(() => {
    const result = compileGeometry(readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'));
    assert(result.ok, JSON.stringify(result.diagnostics));
  });
  for (const args of calls) {
    const [face, hits, rim] = args;
    const n = new Set([...face.t, ...hits.flat(), ...rim].map((p) => p.join())).size;
    if (n > 100) compare(`${name}-${n}`, [args]);
  }
  compare(name, calls);
}
const p = (x, y) => exactPoint([x, y, 0]);
const face = (n) => triangle([p(0, 0), p(n, 0), p(0, n)]);
compare('rim', [[face(128), [], Array.from({ length: 125 }, (_, i) => p(i + 1, 0))]]);
compare('comb', [
  [
    face(96),
    Array.from({ length: 24 }, (_, i) => [p(2 * i + 1, 1 + (i % 3)), p(2 * i + 2, 24 + (i % 5))]),
    [],
  ],
]);
