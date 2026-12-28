// Compare with a pinned subdivider without switching the working tree.
// Load only the pinned file, leaving all other geometry code unchanged.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { subdivide as projected } from '../../src/geometry/solids/subdivision.ts';

import { referenceModule } from './reference.mjs';

const path = 'src/geometry/solids/subdivision.ts';
const revisions = {
  projected: '2cb893d512890d7fe699f56d5534f879d2110e6a',
  ranks: '58ed6a3f04874b69843cf7b3dfb5fed4f4bdb30f',
  turns: 'ab7d3271f2b34e5366b7a933d32035148a8a822d',
  blocking: 'd0edf6202f4597e96cda80458b0062555b3ffe68',
};
const selected = Object.keys(revisions).filter(
  (name) => process.argv.includes(`--${name}`) || process.argv.includes(`--compare-${name}`),
);
assert(selected.length <= 1, 'Select one subdivision comparison');
const mode = selected[0] ?? 'projected';
export const modes = ['original', mode];
const revision = revisions[mode];
const { subdivide: original } = await referenceModule(revision, path);

export let subdivide = projected;
export function previous(run) {
  subdivide = original;
  try {
    return run();
  } finally {
    subdivide = projected;
  }
}

const boolean = new URL('../../src/geometry/solids/boolean.ts', import.meta.url).href;
let linked = false;
const hook = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL !== boolean || id !== './subdivision.js') return next(id, context);
    linked = true;
    return next(import.meta.url, context);
  },
});
export function ready() {
  hook.deregister();
  assert(linked, 'Cannot observe subdivision');
}

export function capture(run) {
  const calls = [];
  subdivide = (...args) => {
    const result = projected(...args);
    if (result.length > 1) calls.push(args);
    return result;
  };
  try {
    run();
    return calls;
  } finally {
    subdivide = projected;
  }
}
