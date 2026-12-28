// Switch both the comparator inside meet and the direct comparator callers.
// The old planner has its own comparator and ignores the new fourth argument.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as planner from '../../src/geometry/solids/edge-splits.ts';
import * as exact from '../../src/geometry/solids/exact.ts';
import { referenceModule } from './reference.mjs';

export * from '../../src/geometry/solids/exact.ts';
export let { compare, meet } = exact;
export let { planEdgeSplits } = planner;
export const modes = ['original', 'reused'];

const revision = '2ec133e2b0edc66876733c9016a40ba1a0453445';
const before = await referenceModule(revision, 'src/geometry/solids/exact.ts');
const splits = await referenceModule(revision, 'src/geometry/solids/edge-splits.ts');

export function previous(run) {
  ({ compare, meet } = before);
  ({ planEdgeSplits } = splits);
  try {
    return run();
  } finally {
    ({ compare, meet } = exact);
    ({ planEdgeSplits } = planner);
  }
}

const root = new URL('../../src/geometry/solids/', import.meta.url).href;
const pending = new Set([
  'boolean.ts:./exact.js',
  'boolean.ts:./edge-splits.js',
  'boundary.ts:./exact.js',
  'subdivision.ts:./exact.js',
]);
const hook = registerHooks({
  resolve(id, context, next) {
    const parent = context.parentURL;
    if (parent?.startsWith(root) && pending.delete(`${parent.slice(root.length)}:${id}`))
      return next(import.meta.url, context);
    return next(id, context);
  },
});
export function ready() {
  hook.deregister();
  assert.deepEqual([...pending], []);
}

// Capture actual flange inputs once. Replay the two costs independently
// so unrelated work and full-build variance do not hide the differences.
// Let this module finish linking before importing its redirected callers.
if (import.meta.main) setImmediate(replayFlange);
async function replayFlange() {
  const { readFileSync } = await import('node:fs');
  const { compileGeometry } = await import('../../src/index.ts');
  ready();
  const pairs = [];
  const plans = [];
  meet = (...args) => {
    pairs.push(args);
    return exact.meet(...args);
  };
  planEdgeSplits = (...args) => {
    assert.equal(args[3], 'canonical');
    plans.push(args);
    return planner.planEdgeSplits(...args);
  };
  const result = compileGeometry(readFileSync('test/fixtures/models/solid-flange.mdg', 'utf8'));
  assert(result.ok, JSON.stringify(result.diagnostics));

  function replay(name, calls, old, current) {
    assert(calls.length);
    assert.notEqual(old, current);
    const expected = calls.map((args) => old(...args));
    assert.deepEqual(
      calls.map((args) => current(...args)),
      expected,
    );
    for (const fn of [old, current, current, old, current, old, old, current]) {
      const start = performance.now();
      const actual = calls.map((args) => fn(...args));
      const elapsed = performance.now() - start;
      assert.deepEqual(actual, expected);
      console.log(name, fn === old ? modes[0] : modes[1], calls.length, elapsed.toFixed(1));
    }
  }
  replay('meet', pairs, before.meet, exact.meet);
  replay('splits', plans, splits.planEdgeSplits, planner.planEdgeSplits);
}
