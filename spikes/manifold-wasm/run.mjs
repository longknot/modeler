import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bridge } from './adapter.mjs';

const dir = resolve(process.argv[2]);
assert.equal(JSON.parse(readFileSync(resolve(dir, 'package.json'))).version, '3.4.0');
const now = () => performance.now();
const t = now();
const { default: Module } = await import(pathToFileURL(resolve(dir, 'manifold.js')));
const imported = now();
const wasm = await Module();
wasm.setup();
console.log(JSON.stringify({ importMs: imported - t, setupMs: now() - imported }));
if (process.argv.includes('--startup')) process.exit(0);
const adapter = bridge(wasm);
const native = await import('../../src/geometry/solids/index.ts');
let mode;
let row;
function phase(key, fn, ...args) {
  const start = now();
  const value = fn(...args);
  row[key] = (row[key] ?? 0) + now() - start;
  if (mode !== 'wasm') return value;
  return { ok: true, value };
}
export function prepareSolid(m) {
  const input =
    mode === 'rounded'
      ? {
          ...m,
          positions: m.positions.map((p) => p.map(Math.fround)),
          sources: m.sources.map(() => ({})),
        }
      : m;
  return phase('prepare', mode !== 'wasm' ? native.prepareSolid : adapter.prepare, input);
}
export function combineSolids(op, a, b) {
  return phase('combine', mode !== 'wasm' ? native.combineSolids : adapter.combine, op, a, b);
}
export function solidBuffers(s, f) {
  return phase('buffers', mode !== 'wasm' ? native.solidBuffers : adapter.buffers, s, f);
}
let linked = false;
const hook = registerHooks({
  resolve(id, c, next) {
    if (id === './solids/index.js' && c.parentURL.endsWith('/geometry/index.ts')) {
      linked = true;
      return next(import.meta.url, c);
    }
    return next(id, c);
  },
});
async function run() {
  const { audit } = await import('./audit.mjs');
  const { compileGeometry } = await import('../../src/index.ts');
  hook.deregister();
  assert(linked);
  const control = process.argv.includes('--float32');
  const modes = [control ? 'rounded' : 'native', 'wasm'];
  if (process.argv.includes('--reverse')) modes.reverse();
  for (const name of ['flange', 'manifold', 'shadows']) {
    const source = readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8');
    const cycle = [...modes, ...modes.toReversed()];
    const order = [...modes, ...cycle, ...cycle];
    const last = {};
    for (const [index, engine] of order.entries()) {
      mode = engine;
      row = { name, mode, index };
      const start = now();
      let r;
      try {
        r = compileGeometry(source);
      } finally {
        adapter.dispose();
      }
      row.total = now() - start;
      if (!r.ok && mode === 'rounded' && name === 'manifold') {
        assert.equal(r.diagnostics[0].code, 'GEO-E011');
        assert(row.combine > 0);
        console.log(JSON.stringify({ ...row, error: r.diagnostics }));
        continue;
      }
      assert(r.ok, JSON.stringify(r.diagnostics));
      assert(row.combine > 0 && row.buffers > 0);
      const g = r.geometry;
      if (last[mode]) assert.deepEqual(g, last[mode]);
      last[mode] = g;
      console.log(
        JSON.stringify({ ...row, tris: g.positions.length / 12, mats: g.materials.length }),
      );
    }
    const results = {};
    for (const [engine, g] of Object.entries(last)) {
      const start = now();
      const metrics = audit(g);
      results[engine] = metrics;
      console.log(JSON.stringify({ name, engine, metrics, auditMs: now() - start }));
      assert(!metrics.error, metrics.error);
    }
    if (control && !results.rounded) continue;
    const a = control ? results.rounded : results.native;
    const b = results.wasm;
    assert.deepEqual(b.shells, a.shells);
    assert.deepEqual(b.bounds, a.bounds);
    assert.deepEqual(Object.keys(a.areas).sort(), Object.keys(b.areas).sort());
    for (const key of Object.keys(a.areas))
      assert(Math.abs(a.areas[key] - b.areas[key]) < 1e-6 * a.areas[key]);
    for (const key of ['area', 'volume']) assert(Math.abs(a[key] - b[key]) < 1e-6 * a[key]);
  }
}
setImmediate(run);
