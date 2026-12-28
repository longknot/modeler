// Run the same face inputs through both subdividers. Count cache misses in a
// separate process to avoid timing any interception of the orientation test.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { lineSide as side } from '../../src/geometry/clipping/rational.ts';
export * from '../../src/geometry/clipping/rational.ts';

let turns = 0;
export function lineSide(line, p) {
  turns++;
  return side(line, p);
}

async function replay() {
  assert(
    ['--ranks', '--turns', '--blocking'].some((arg) => process.argv.includes(arg)),
    'Pass --ranks, --turns or --blocking',
  );
  const count = process.argv.includes('--counts');
  const path = new URL('../../src/geometry/solids/subdivision.ts', import.meta.url).href;
  const hook =
    count &&
    registerHooks({
      resolve(id, context, next) {
        if (context.parentURL?.startsWith(path) && id === '../clipping/rational.js')
          return next(import.meta.url, context);
        return next(id, context);
      },
    });
  const control = await import('./subdivision-control.mjs');
  if (hook) hook.deregister();
  const { compileGeometry } = await import('../../src/index.ts');
  control.ready();
  const current = control.subdivide;
  const original = control.previous(() => control.subdivide);
  assert.notEqual(current, original);

  for (const name of ['flange', 'manifold', 'shadows']) {
    const source = readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8');
    const calls = control.capture(() => {
      const result = compileGeometry(source);
      assert(result.ok, JSON.stringify(result.diagnostics));
    });
    const large = calls.filter(
      ([face, hits, rim]) =>
        new Set([...face.t, ...hits.flat(), ...rim].map((p) => p.join())).size > 100,
    );
    for (const [group, inputs] of [
      ['all', calls],
      ['over100', large],
    ]) {
      if (!inputs.length) continue;
      const expected = inputs.map((args) => original(...args));
      assert.deepEqual(
        inputs.map((args) => current(...args)),
        expected,
      );
      const order = count
        ? [original, current]
        : [original, current, current, original, current, original, original, current];
      for (const fn of order) {
        turns = 0;
        const start = performance.now();
        const actual = inputs.map((args) => fn(...args));
        const elapsed = performance.now() - start;
        assert.deepEqual(actual, expected);
        if (count) assert(turns > 0);
        console.log(
          name,
          group,
          inputs.length,
          control.modes[fn === original ? 0 : 1],
          count ? turns : elapsed.toFixed(2),
        );
      }
    }
  }
}
// The counting hook redirects imports back here once this module has linked.
setImmediate(replay);
