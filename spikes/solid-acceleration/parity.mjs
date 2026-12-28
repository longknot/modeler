import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { exactControl } from './exact-control.mjs';
const { capture, current, reference, ready, modes } = await exactControl(
  process.argv.includes('--section') ? 'section' : 'parity',
);

const { compileGeometry } = await import('../../src/index.ts');
ready();
const source = readFileSync('test/fixtures/models/solid-flange.mdg', 'utf8');
const calls = capture(() => {
  const result = compileGeometry(source);
  assert(result.ok, JSON.stringify(result.diagnostics));
});
assert(calls.length);
assert.notEqual(reference, current);
const expected = calls.map((args) => reference(...args));
for (const fn of [reference, current, current, reference, current, reference, reference, current]) {
  const start = performance.now();
  const actual = calls.map((args) => fn(...args));
  console.log(
    fn === reference ? modes[0] : modes[1],
    calls.length,
    (performance.now() - start).toFixed(1),
  );
  assert.deepEqual(actual, expected);
}
