import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Switch only the factor lookup in memory. Keep the same conversion,
// placement, rounding, diagonal repair and buffer packing in both paths.
export const modes = ['direct', 'cached'];
export let direct = false;
export function previous(run) {
  direct = true;
  try {
    return run();
  } finally {
    direct = false;
  }
}
const buffers = new URL('../../src/geometry/solids/buffers.ts', import.meta.url).href;
let linked = false;
const hook = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (url !== buffers) return result;
    const source = String(result.source);
    const marker = 'function factorLookup(){';
    assert(source.includes(marker));
    linked = true;
    const header = `import {direct as uncached, observe} from ${JSON.stringify(import.meta.url)};`;
    const body = source.replace(marker, `${marker}if(uncached)return barycentric;`);
    const tail = import.meta.main ? 'solidBuffers=observe(solidBuffers);' : '';
    return { ...result, source: `${header}\n${body}\n${tail}` };
  },
});
export function ready() {
  hook.deregister();
  assert(linked);
}

const calls = [];
export function observe(fn) {
  return (...args) => {
    calls.push(() => fn(...args));
    return fn(...args);
  };
}

// Link the control module before importing its redirected callers.
if (import.meta.main) setImmediate(replay);
async function replay() {
  const { readFileSync } = await import('node:fs');
  const { compileGeometry } = await import('../../src/index.ts');
  ready();
  for (const name of ['flange', 'manifold', 'shadows', 'uncut']) {
    // Every face of the uncut sphere owns a separate basis. No factors repeat.
    const source =
      name === 'uncut'
        ? 'startshape MAIN\nrule MAIN = solid(SPHERE)\nrule SPHERE { BALL {} }'
        : readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8');
    const result = compileGeometry(source);
    assert(result.ok, JSON.stringify(result.diagnostics));
    assert.equal(calls.length, 1);
    const cached = calls.pop();
    const baseline = () => previous(cached);
    const expected = baseline();
    assert(expected.ok);
    assert.deepEqual(cached(), expected);
    for (const run of [baseline, cached, cached, baseline, cached, baseline, baseline, cached]) {
      const start = performance.now();
      const actual = run();
      const elapsed = performance.now() - start;
      assert.deepEqual(actual, expected);
      console.log(name, run === baseline ? 'direct' : 'cached', elapsed.toFixed(2));
    }
  }
}
