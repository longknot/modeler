// Install timers only in the stage run. Use the plain and CPU runs to
// cross-check overhead, sampled stacks and exact GLB byte identity.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

export let stages;
let stage;
let audit;
let contact;
let labels;
export function reset() {
  stages = [];
  labels = [];
}
function watch(name, fn) {
  if (name === 'solidInputs')
    return (...args) => {
      const result = fn(...args);
      labels.push(
        ...(result.solidSources ?? []).map((s) => s.name),
        ...(result.solidOperations ?? []).filter((op) => op.op !== 'solid').map((op) => op.name),
      );
      return result;
    };
  if (['prepareSolid', 'combineSolids', 'solidBuffers'].includes(name))
    return (...args) => {
      stage = {
        name,
        label: name === 'solidBuffers' ? 'draw' : labels.shift(),
        timers: {},
        audits: [],
      };
      stages.push(stage);
      const start = performance.now();
      const result = fn(...args);
      stage.ms = performance.now() - start;
      assert(result.ok, JSON.stringify(result.diagnostics));
      stage.faces = result.value.faces?.length ?? result.value.positions.length / 12;
      stage = undefined;
      return result;
    };
  if (name === 'boundary')
    return (...args) => {
      // Inspect homogeneous weights once per vertex, outside the pair timer.
      const bits = args[0].map((p) => p[3].toString(2).length).sort((a, b) => a - b);
      audit = {
        faces: args[1].length,
        vertices: bits.length,
        weightBits: [0.5, 0.95, 1].map((q) => bits[Math.ceil(q * bits.length) - 1] ?? 0),
        pairs: {},
      };
      stage.audits.push(audit);
      const start = performance.now();
      try {
        return fn(...args);
      } finally {
        audit.ms = performance.now() - start;
        audit = undefined;
      }
    };
  if (name === 'meet')
    return (a, b) => {
      const hit = fn(a, b);
      if (audit) contact = hit === null ? 'coplanar' : hit.length ? 'touch' : 'separate';
      else {
        stage.candidates = (stage.candidates ?? 0) + 1;
        if (hit?.length) stage.cuts = (stage.cuts ?? 0) + 1;
      }
      return hit;
    };
  if (name === 'checkPair')
    return (a, b, classify) => {
      contact = 'shared'; // meet overwrites this on the general path.
      const start = performance.now();
      fn(a, b, classify);
      const ms = performance.now() - start;
      const common =
        Number(b.t.includes(a.t[0])) + Number(b.t.includes(a.t[1])) + Number(b.t.includes(a.t[2]));
      const plane =
        contact === 'coplanar' && a.n[0] === 0n && a.n[1] === 0n ? 'horizontal' : contact;
      const key = `${plane}-${common}`;
      audit.pairs[key] ??= { count: 0, ms: 0 };
      const bin = audit.pairs[key];
      bin.count++;
      bin.ms += ms;
    };
  return (...args) => {
    const start = performance.now();
    try {
      return fn(...args);
    } finally {
      stage.timers[name] ??= { count: 0, ms: 0 };
      const bin = stage.timers[name];
      bin.count++;
      bin.ms += performance.now() - start;
    }
  };
}

// Append wrappers to module-local function bindings after tsx transpilation.
// Fail loudly if a refactor changes a monitored module or function.
const root = new URL('../../src/', import.meta.url).href;
const pending = new Map([
  ['evaluator/index.ts', ['solidInputs']],
  ['geometry/solids/boolean.ts', ['prepareSolid', 'combineSolids', 'winding']],
  ['geometry/solids/buffers.ts', ['solidBuffers']],
  ['geometry/solids/boundary.ts', ['boundary', 'checkPair']],
  ['geometry/solids/exact.ts', ['meet']],
  ['geometry/solids/subdivision.ts', ['subdivide']],
  ['geometry/solids/edge-splits.ts', ['planEdgeSplits']],
  ['geometry/solids/contraction.ts', ['contracted']],
  ['geometry/solids/diagonals.ts', ['repairDiagonals']],
]);
const hooks = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.startsWith(root)) return result;
    const file = url.slice(root.length);
    const names = pending.get(file);
    if (!names) return result;
    pending.delete(file);
    let source = String(result.source);
    source += `\nimport { watch as observeSolid } from ${JSON.stringify(import.meta.url)};\n`;
    for (const name of names) {
      assert(source.includes(`function ${name}(`), `Missing ${name}`);
      source += `${name}=observeSolid('${name}',${name});\n`;
    }
    return { ...result, source };
  },
});
export { watch };
export function ready() {
  hooks.deregister();
  assert.deepEqual([...pending.keys()], []);
}
