// Compile modified copies in memory, leaving the shipping imports untouched.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import * as original from '../../src/geometry/solids/boolean.ts';
import { observe } from './regions.mjs';

export const prepareSolid = original.prepareSolid;
const solids = new URL('../../src/geometry/solids/', import.meta.url);
const helper = new URL('./regions.mjs', import.meta.url).href;
function edit(text, before, after) {
  assert.equal(text.split(before).length, 2, `Check spike insertion point ${before}`);
  return text.replace(before, after);
}
const subdivision = new URL('subdivision.ts?regions', solids).href;
const copies = new Map();
function copy(url, code) {
  copies.set(
    url,
    `import { Regions, Stream, bridges, stats } from '${helper}';\n${stripTypeScriptTypes(code)}`,
  );
}
let split = readFileSync(new URL('subdivision.ts', solids), 'utf8');
split = edit(
  split,
  'const xyz = points.map(cartesian);',
  'const required = segments.length; const xyz = points.map(cartesian);',
);
copy(
  subdivision,
  edit(
    split,
    'return triangles.map((t) => corners(points, t));',
    `
  const parts = triangles.map((t) => corners(points, t));
  parts.bridges = bridges(n, segments, required, triangles);
  return parts;`,
  ),
);

let code = readFileSync(new URL('boolean.ts', solids), 'utf8');
code = edit(code, 'return fragmentWinding(', 'if (stats) stats.rays++; return fragmentWinding(');
code = edit(
  code,
  'function winding(',
  `
function winding(op,k,f,t,other,cache) {
  if (!stats) return sample(op,k,f,t,other,cache);
  stats.samples++;
  const start = performance.now();
  const w = sample(op,k,f,t,other,cache);
  stats.classifyMs += performance.now() - start;
  return w;
}
function sample(`,
);
const url = (mode) => new URL(`boolean.ts?${mode}`, solids).href;
copy(url('count'), code);
const loop = 'for (const [i, f] of at(shapes, k).entries()) {';
let stream = edit(code, loop, `const cache = new Stream(m.vertices, at(indexes, 1-k)); ${loop}`);
stream = edit(
  stream,
  'winding(op, k, f, t, at(indexes, 1 - k))',
  'winding(op, k, f, t, at(indexes, 1 - k), cache)',
);
stream = edit(stream, 'part: Points, other: FaceIndex)', 'part: Points, other: FaceIndex, cache)');
stream = edit(
  stream,
  'if (stats) stats.rays++; return fragmentWinding(op, input, inside(p, other, xyz));',
  `const parity = cache.parity(part, p, xyz, () => {
    if (stats) stats.rays++;
    return inside(p, other, xyz);
  });
  return fragmentWinding(op, input, parity);`,
);
copy(url('stream'), stream);
copy(
  url('guarded'),
  edit(
    stream,
    'new Stream(m.vertices, at(indexes, 1-k))',
    'new Stream(m.vertices, at(indexes, 1-k), true)',
  ),
);
code = edit(code, loop, `const groups = new Regions(m.vertices, at(indexes, 1-k)); ${loop}`);
code = edit(
  code,
  `for (const t of pieces) {
          const w = winding(op, k, f, t, at(indexes, 1 - k));`,
  `groups.add(i,pieces);
      }
      const classify = (i,t) => winding(op, k, at(at(shapes,k),i), t, at(indexes, 1-k));
      for (const {i,t,w} of groups.ordered(classify)) {`,
);
code = edit(
  code,
  '        }\n      }\n    }\n    return boundary',
  '      }\n    }\n    return boundary',
);
copy(url('stars'), code);
copy(url('regions'), edit(code, "'./subdivision.js'", JSON.stringify(subdivision)));
const loader = registerHooks({
  load(id, context, next) {
    if (!copies.has(id)) return next(id, context);
    return { format: 'module', shortCircuit: true, source: copies.get(id) };
  },
});
const variants = { native: original };
try {
  for (const name of ['count', 'stars', 'regions', 'stream', 'guarded'])
    variants[name] = await import(url(name));
} finally {
  loader.deregister();
}
let current = original;
export function compare(name) {
  current = variants[name];
  assert(current);
  return { ready, modes: ['native', name], previous: (fn) => run('native', fn) };
}
export function combineSolids(...args) {
  return current.combineSolids(...args);
}
export function run(name, fn, stats) {
  assert(variants[name]);
  const saved = current;
  current = name === 'native' && stats ? variants.count : variants[name];
  observe(stats);
  try {
    return fn();
  } finally {
    observe(undefined);
    current = saved;
  }
}
let linked = false;
const hook = registerHooks({
  resolve(id, context, next) {
    if (id !== './boolean.js' || context.parentURL !== new URL('index.ts', solids).href)
      return next(id, context);
    linked = true;
    return next(import.meta.url, context);
  },
});
export function ready() {
  hook.deregister();
  assert(linked, 'Cannot observe native solid operations');
}
