// Cost experiment for the fixed counterbored flange only. No library flags.
// Run with node --import tsx in a separate process. Never export unchecked meshes.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { registerHooks } from 'node:module';
import { cpus } from 'node:os';
import { join } from 'node:path';

const directory = process.argv[2];
const profileOnly = process.argv[3] === '--cpu';
assert(directory, 'Pass an output directory');
const source = readFileSync('test/fixtures/models/solid-flange.mdg', 'utf8');
const digest = (data) => createHash('sha256').update(data).digest('hex');
assert.equal(digest(source), '3b5702278f4118e3268be82a7dbd944f6dd4a3317252dcee14fb10adb9fb8180');
const reference = 'f0bdb6ac2c21fa23f24d494800b2ba10613fe2e5cf91d56d0330d59a60672d47';

const modes = ['full', 'coplanarOff', 'roundedPairsOnly', 'pairsOff', 'minimal'];
let mode;
let current;
let stages;
let sweeps;
let bypasses;
const monitor = {
  skipCoplanar: false,
  skipPairs() {
    const skip =
      mode === 'minimal' ||
      mode === 'pairsOff' ||
      (mode === 'roundedPairsOnly' && current !== 'solidBuffers');
    if (!skip) sweeps++;
    return skip;
  },
  skipResult() {
    if (mode !== 'minimal') return false;
    bypasses++;
    return true;
  },
  time(name, fn) {
    return (...args) => {
      current = name;
      const start = performance.now();
      const result = fn(...args);
      const ms = performance.now() - start;
      assert(result.ok, JSON.stringify(result.diagnostics));
      stages.push({
        name,
        ms,
        faces: result.value.faces?.length ?? result.value.positions.length / 12,
      });
      current = undefined;
      return result;
    };
  },
};
const root = new URL('../../src/geometry/solids/', import.meta.url).href;
const pending = new Set(['boundary.ts', 'boolean.ts', 'buffers.ts']);
function replace(text, search, replacement) {
  assert.equal(text.split(search).length, 2, `Expected one occurrence of ${search}`);
  return text.replace(search, replacement);
}
// Hook only the in-memory modules in this process. Leave operand intersections,
// winding repair on the three inputs, contraction and packing untouched.
globalThis.__flangeExperiment = monitor;
const hooks = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.startsWith(root)) return result;
    const file = url.slice(root.length);
    if (!pending.delete(file)) return result;
    let text = String(result.source);
    if (file === 'boundary.ts') {
      text = replace(
        text,
        'const hit=meet(a,b);',
        'const hit=meet(a,b);if(hit===null&&bench.skipCoplanar)return;',
      );
      const query =
        'for(const[i,f]of shapes.entries())for(const j of index.pairs(f,i))checkPair(f,at(shapes,j),classify);';
      text = replace(text, query, `if(!bench.skipPairs()){${query}}`);
      // In minimal mode only prepareSolid needs a real boundary. The two
      // cuts are consumed without shell data and the final audit is omitted.
      const header = 'function boundary(vertices,faces,sources,repair=false){';
      text = replace(
        text,
        header,
        `${header}if(!repair&&bench.skipResult())return {vertices,faces,sources};`,
      );
    } else {
      if (file === 'buffers.ts') {
        const header = 'function audit(s,input,points,faces,sourceIds){';
        text = replace(text, header, `${header}if(bench.skipResult())return;`);
      }
      const names = file === 'buffers.ts' ? ['solidBuffers'] : ['prepareSolid', 'combineSolids'];
      for (const name of names) text += `\n${name}=bench.time('${name}',${name});`;
    }
    return { ...result, source: `const bench=globalThis.__flangeExperiment;\n${text}` };
  },
});
const { compileGeometry, exportGLB } = await import('../../src/index.ts');
hooks.deregister();
globalThis.__flangeExperiment = undefined;
assert.equal(pending.size, 0);

const rows = [];
function setup(modeName) {
  mode = modeName;
  monitor.skipCoplanar = mode === 'coplanarOff';
  stages = [];
  sweeps = 0;
  bypasses = 0;
}
function verify(result) {
  assert(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(
    stages.map((s) => s.faces),
    [360, 188, 356, 1008, 2418, 2414],
  );
  assert.equal(
    sweeps,
    { full: 6, coplanarOff: 6, roundedPairsOnly: 1, pairsOff: 0, minimal: 0 }[mode],
  );
  assert.equal(bypasses, mode === 'minimal' ? 3 : 0);
  const glb = digest(exportGLB(result.geometry));
  assert.equal(glb, reference);
  return glb;
}
function run(modeName, round) {
  setup(modeName);
  const cpu = process.cpuUsage();
  const start = performance.now();
  const result = compileGeometry(source);
  const ms = performance.now() - start;
  const { user, system } = process.cpuUsage(cpu);
  const glb = verify(result);
  const row = { round, mode, ms, cpuMs: (user + system) / 1000, sweeps, bypasses, glb, stages };
  rows.push(row);
  console.log(round, mode, ms.toFixed(1), glb.slice(0, 12));
  writeFileSync(
    join(directory, 'validation.json'),
    JSON.stringify(
      {
        node: process.version,
        cpu: cpus()[0]?.model,
        source: digest(source),
        rows,
      },
      null,
      2,
    ),
  );
}

if (!profileOnly) {
  // Alternate order and rotate to spread JIT warm-up and slow intervals.
  run('full', 0);
  const rotated = [...modes.slice(2), ...modes.slice(0, 2)];
  for (const [i, order] of [modes, modes.toReversed(), rotated, rotated.toReversed()].entries())
    for (const name of order) run(name, i + 1);
} else {
  // Warm up the same workload in a separate process. Keep GLB verification
  // outside the V8 capture, just as in the timed series.
  setup('minimal');
  verify(compileGeometry(source));
  setup('minimal');
  const session = new Session();
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 1000 });
  await session.post('Profiler.start');
  const result = compileGeometry(source);
  const { profile } = await session.post('Profiler.stop');
  session.disconnect();
  verify(result);
  writeFileSync(join(directory, 'minimal.cpuprofile'), JSON.stringify(profile));
}
