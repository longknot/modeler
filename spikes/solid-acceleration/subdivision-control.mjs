// Compare with the last 3D subdivider without switching the working tree.
// Load only the pinned file, leaving all other geometry code unchanged.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { subdivide as projected } from '../../src/geometry/solids/subdivision.ts';

const path = 'src/geometry/solids/subdivision.ts';
const revision = '2cb893d512890d7fe699f56d5534f879d2110e6a';
const source = execFileSync('git', ['show', `${revision}:${path}`], { encoding: 'utf8' });
const reference = new URL(`../../${path}?reference`, import.meta.url).href;
const loader = registerHooks({
  load(url, context, next) {
    if (url !== reference) return next(url, context);
    return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(source) };
  },
});
const { subdivide: original } = await import(reference);
loader.deregister();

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
