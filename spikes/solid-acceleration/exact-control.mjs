// Redirect the two exact predicate callers, switching only the benchmarked function.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import * as exact from '../../src/geometry/solids/exact.ts';
import { referenceModule } from './reference.mjs';
export * from '../../src/geometry/solids/exact.ts';

export let { inside, meet } = exact;

export async function exactControl(mode) {
  assert(mode === 'section' || mode === 'parity');
  const section = mode === 'section';
  const revision = section
    ? '43042cf1d78350eed1906adefc80f91b6de1ae9e'
    : 'd12612278540b2f871aa4fb074ff3d262c2a2eaa';
  const name = section ? 'meet' : 'inside';
  const reference = (await referenceModule(revision, 'src/geometry/solids/exact.ts'))[name];
  const current = exact[name];
  function using(fn, run) {
    if (section) meet = fn;
    else inside = fn;
    try {
      return run();
    } finally {
      ({ inside, meet } = exact);
    }
  }
  const pending = new Set(
    ['boolean', 'boundary'].map(
      (name) => new URL(`../../src/geometry/solids/${name}.ts`, import.meta.url).href,
    ),
  );
  const hook = registerHooks({
    resolve(id, context, next) {
      if (id !== './exact.js' || !pending.delete(context.parentURL)) return next(id, context);
      return next(import.meta.url, context);
    },
  });
  return {
    modes: ['original', section ? 'reused' : 'projected'],
    current,
    reference,
    ready() {
      hook.deregister();
      assert.equal(pending.size, 0, `Cannot observe both ${name} callers`);
    },
    previous: (run) => using(reference, run),
    capture(run) {
      const calls = [];
      using((...args) => {
        calls.push(args);
        return current(...args);
      }, run);
      return calls;
    },
  };
}
