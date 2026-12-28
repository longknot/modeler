import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

export const modes = ['original', 'indexed'];
let set;
let current;
let original;
export function bind(assign, api) {
  set = assign;
  current = [api.distance, api.separated];
  const { dot, offset, at } = api;
  original = [
    (f, p) => dot(f.n, offset(p, f.t[0])),
    (a, b) =>
      a.bounds.some(([lo, hi], i) => {
        const [l, h] = at(b.bounds, i);
        return lo > h || hi < l;
      }),
  ];
}
const exact = new URL('../../src/geometry/solids/exact.ts', import.meta.url).href;
const hook = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (url !== exact) return result;
    return {
      ...result,
      source: `${String(result.source)}\nimport {bind} from ${JSON.stringify(import.meta.url)};bind((d,s)=>{distance=d;separated=s},{distance,separated,dot,offset,at});`,
    };
  },
});
export function ready() {
  hook.deregister();
  assert(set, 'Preload predicates.mjs before importing geometry');
  set(...current);
}
export function previous(run) {
  set(...original);
  try {
    return run();
  } finally {
    set(...current);
  }
}

if (import.meta.main) setImmediate(replay);
async function replay() {
  const { compileGeometry } = await import('../../src/index.ts');
  const { FaceIndex } = await import('../../src/geometry/solids/spatial.ts');
  ready();
  const query = FaceIndex.prototype.query;
  for (const name of ['flange', 'manifold', 'shadows']) {
    const queries = [];
    const distances = [];
    FaceIndex.prototype.query = function (box, before) {
      queries.push([this, box, before]);
      return query.call(this, box, before);
    };
    set((f, p) => {
      distances.push([f, p]);
      return current[0](f, p);
    }, current[1]);
    const result = compileGeometry(readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'));
    FaceIndex.prototype.query = query;
    assert(result.ok, JSON.stringify(result.diagnostics));
    for (const [kind, run] of [
      ['query', () => queries.map(([index, box, before]) => index.query(box, before))],
      ['distance', (d) => distances.map(([f, p]) => d(f, p))],
    ]) {
      set(...original);
      const expected = run(original[0]);
      console.log(name, kind, 'counts', expected.length);
      for (const variant of [
        current,
        original,
        original,
        current,
        current,
        original,
        original,
        current,
      ]) {
        set(...variant);
        const start = performance.now();
        const actual = run(variant[0]);
        const ms = performance.now() - start;
        assert.deepEqual(actual, expected);
        console.log(`${name}-${kind}`, variant === current ? modes[1] : modes[0], ms.toFixed(2));
      }
    }
  }
}
