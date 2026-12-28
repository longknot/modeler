import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { capture, inside, previous, ready } from './parity-control.mjs';

const { compileGeometry } = await import('../../src/index.ts');
ready();
const source = readFileSync('test/fixtures/models/solid-flange.mdg', 'utf8');
const calls = capture(() => {
  const result = compileGeometry(source);
  assert(result.ok, JSON.stringify(result.diagnostics));
});
assert(calls.length);
const reference = previous(() => inside);
assert.notEqual(reference, inside);
const expected = calls.map((args) => reference(...args));
for (const fn of [reference, inside, inside, reference, inside, reference, reference, inside]) {
  const start = performance.now();
  const actual = calls.map((args) => fn(...args));
  console.log(
    fn === reference ? 'original' : 'projected',
    calls.length,
    (performance.now() - start).toFixed(1),
  );
  assert.deepEqual(actual, expected);
}
