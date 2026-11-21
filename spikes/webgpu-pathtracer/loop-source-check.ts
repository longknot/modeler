// CPU checks for the isolated compiler-shape experiment; no GPU required.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loopModeFromQuery, loopSource } from './loop-source.js';

assert.equal(loopModeFromQuery(new URLSearchParams()), 'original');
for (const mode of ['original', 'bounded'] as const)
  assert.equal(loopModeFromQuery(new URLSearchParams({ loops: mode })), mode);
for (const mode of ['', 'bad', '0'])
  assert.throws(() => loopModeFromQuery(new URLSearchParams({ loops: mode })), /Traversal loops/);
const raw = ['trace.wgsl', 'occlusion-map.wgsl', 'raster-map.wgsl']
  .map((name) => readFileSync(new URL(name, import.meta.url), 'utf8'))
  .join('\n');
assert.equal(loopSource(raw, 'original'), raw);
assert.equal((raw.match(/^\s*loop \{/gm) ?? []).length, 8, 'Review changed traversal source');
assert.equal((raw.match(/while \(index<arrayLength\(&nodes\)\)/g) ?? []).length, 1);
const bounded = loopSource(raw, 'bounded');
assert.doesNotMatch(bounded, /^\s*loop \{|while \(index<arrayLength\(&nodes\)\)/m);
const declarations = [
  ...bounded.matchAll(/for \(var (spikeTraversalStep\d+) = 0u; \1 < 0xffffffffu; \1\+\+\)/g),
];
assert.equal(declarations.length, 9);
assert.equal(new Set(declarations.map((m) => m[1])).size, 9);
assert.match(bounded, /if \(index>=arrayLength\(&nodes\)\) \{ break; \}/);
assert.equal(loopSource(bounded, 'bounded'), bounded);
assert.equal(loopSource('// loop {\nfn untouched() {}', 'bounded'), '// loop {\nfn untouched() {}');
for (const snippet of [
  'index=node.escape; continue;',
  'if (stopAtFirst && hit.triangle!=0xffffffffu) { return hit; }',
  'if (nextCount>0u) { let result=triangleIndices[nextFirst]; nextFirst++; nextCount--; return result; }',
  'workgroupBarrier();',
])
  assert.equal(bounded.split(snippet).length, raw.split(snippet).length);
console.log(
  'PASS: original identity, query validation, nine guarded literal loops, unique counters and unchanged exits/barriers',
);
