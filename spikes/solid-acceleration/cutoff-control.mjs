import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// Remove only the cutoff after tsx has compiled the same source for both versions.
export async function variant(mode) {
  const path = new URL('../../src/geometry/solids/spatial.ts', import.meta.url);
  const id = `${path.href}?${mode}`;
  const loader = registerHooks({
    load(url, ctx, next) {
      const result = next(url, ctx);
      if (url !== id || mode === 'cutoff') return result;
      let source = String(result.source);
      function edit(marker, replacement) {
        assert(source.includes(marker), marker);
        source = source.replace(marker, replacement);
      }
      if (mode === 'original') {
        edit('return{bounds,ids,first:Math.min(...ids)}', 'return{bounds,ids}');
        edit(
          'const left=build(ids.slice(0,mid));const right=build(ids.slice(mid));return{bounds,left,right,first:Math.min(left.first,right.first)}',
          'return{bounds,left:build(ids.slice(0,mid)),right:build(ids.slice(mid))}',
        );
        edit('if(node.first>=before||separated(node,box))', 'if(separated(node,box))');
      }
      if (mode === 'contiguous') {
        const start = source.indexOf('const span=');
        const end = source.indexOf('const mid=', start);
        assert(start >= 0 && end > start);
        source = source.slice(0, start) + source.slice(end);
        edit('return hits.sort((a,b)=>a-b)', 'return hits');
      }
      return { ...result, source };
    },
  });
  try {
    return (await import(id)).FaceIndex;
  } finally {
    loader.deregister();
  }
}

export const modes = ['original', 'cutoff'];
const original = await variant('original');
const current = await variant('cutoff');
export let FaceIndex = current;
export function previous(run) {
  FaceIndex = original;
  try {
    return run();
  } finally {
    FaceIndex = current;
  }
}
const pending = new Set(
  ['boolean', 'boundary'].map(
    (name) => new URL(`../../src/geometry/solids/${name}.ts`, import.meta.url).href,
  ),
);
const hook = registerHooks({
  resolve(id, context, next) {
    if (id === './spatial.js' && pending.delete(context.parentURL))
      return next(import.meta.url, context);
    return next(id, context);
  },
});
export function ready() {
  hook.deregister();
  assert.equal(pending.size, 0);
}
