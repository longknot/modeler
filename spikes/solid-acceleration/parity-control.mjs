// Redirect only the two parity callers. All other exact predicates stay current.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { inside as projected } from '../../src/geometry/solids/exact.ts';
import { referenceModule } from './reference.mjs';
export * from '../../src/geometry/solids/exact.ts';

const { inside: original } = await referenceModule(
  'd12612278540b2f871aa4fb074ff3d262c2a2eaa',
  'src/geometry/solids/exact.ts',
);
export let inside = projected;
export function previous(run) {
  inside = original;
  try {
    return run();
  } finally {
    inside = projected;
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
export function ready() {
  hook.deregister();
  assert.equal(pending.size, 0, 'Cannot observe both ray parity callers');
}

// Capture both fragment samples and shell depth queries outside the timer.
export function capture(run) {
  const calls = [];
  inside = (...args) => {
    calls.push(args);
    return projected(...args);
  };
  try {
    run();
    return calls;
  } finally {
    inside = projected;
  }
}
