import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { indexedFaces as cached, corners, triangle } from '../../src/geometry/solids/exact.ts';
export * from '../../src/geometry/solids/exact.ts';

// The per-corner path from 3f064db. Keep all other geometry code fixed.
function direct(vertices, faces) {
  return faces.map((ids) => triangle(corners(vertices, ids)));
}
export const modes = ['direct', 'cached'];
export let indexedFaces = cached;
export function previous(run) {
  indexedFaces = direct;
  try {
    return run();
  } finally {
    indexedFaces = cached;
  }
}
const pending = new Set(
  ['boolean', 'boundary'].map(
    (name) => new URL(`../../src/geometry/solids/${name}.ts`, import.meta.url).href,
  ),
);
const hook = registerHooks({
  resolve(id, context, next) {
    if (id === './exact.js' && pending.delete(context.parentURL))
      return next(import.meta.url, context);
    return next(id, context);
  },
});
export function ready() {
  hook.deregister();
  assert.equal(pending.size, 0);
}

// Let this module link before loading the two redirected callers.
if (import.meta.main) setImmediate(replay);
async function replay() {
  const { readFileSync } = await import('node:fs');
  const { compileGeometry } = await import('../../src/index.ts');
  ready();
  for (const name of ['flange', 'manifold', 'shadows']) {
    const calls = [];
    indexedFaces = (vertices, faces) => {
      calls.push([vertices, faces.slice()]);
      return cached(vertices, faces);
    };
    const result = compileGeometry(readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'));
    assert(result.ok, JSON.stringify(result.diagnostics));
    indexedFaces = cached;
    const run = (fn) => calls.map((args) => fn(...args));
    const expected = run(direct);
    assert.deepEqual(run(cached), expected);
    const ids = calls.map(([, faces]) => faces.flat());
    const total = (get) => ids.reduce((sum, list) => sum + get(list), 0);
    console.log(
      name,
      'counts',
      calls.length,
      total((list) => list.length),
      total((list) => new Set(list).size),
    );
    for (const fn of [direct, cached, cached, direct, cached, direct, direct, cached]) {
      const start = performance.now();
      const actual = run(fn);
      const elapsed = performance.now() - start;
      assert.deepEqual(actual, expected);
      console.log(name, fn === direct ? 'direct' : 'cached', elapsed.toFixed(2));
    }
  }
}
