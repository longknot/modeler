import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { compileGeometry } from '../../src/api/modeler.ts';
import { createSurfaceIndex } from '../../src/api/surface.ts';
import { packLandscape } from '../vehicle-motion/mdg/landscape.mjs';
import { route } from '../vehicle-motion/physics.mjs';
import { dustline, lumen, ok } from './fixtures.mjs';
import { compileModel } from './model.mjs';

// QUERY-S006. Start a fresh process for every observation. No time threshold.
function retained() {
  global.gc();
  global.gc();
  const { heapUsed, arrayBuffers } = process.memoryUsage();
  return (heapUsed + arrayBuffers) / 1048576;
}

function prepare(input, name, mode) {
  const { source, options } = input;
  const start = performance.now();
  let scene;
  let mesh;
  let surface;
  let model;
  if (mode === 'capture') {
    scene = ok(compileGeometry(source, { ...options, captureProjectionTargets: [name] }));
    mesh = scene.projectionTargets.get(name);
  } else {
    model = ok(compileModel(source, options)).model;
    scene = ok(model.sample());
    surface = ok(model.surface(name)).value;
    if (name === 'LAND') mesh = surface.getGeometry();
  }
  // Dustline can start drawing without retaining a host terrain index.
  // Lumen always needs its own ground probes. Both paths retain the scene there.
  const rendered = name === 'LAND' ? packLandscape(scene, mesh.positions) : scene;
  const packed = performance.now();
  if (!surface) surface = createSurfaceIndex(mesh);
  const ready = performance.now();
  return { rendered, surface, model, drawMs: packed - start, readyMs: ready - start };
}

function measure(game, mode) {
  const rally = game === 'dustline';
  const input = rally ? dustline() : lumen();
  const rays = Array.from({ length: 1024 }, (_, i) => {
    if (rally) {
      const [x, z] = route[i % route.length];
      return { origin: [x, 30, z], direction: [0, -1, 0] };
    }
    const a = 2.4 * i;
    const y = (i + 0.5) / 512 - 1;
    const r = Math.sqrt(1 - y * y);
    const v = [r * Math.cos(a), y, r * Math.sin(a)];
    return { origin: v.map((x) => 19 * x), direction: v.map((x) => -x) };
  });
  const base = retained();
  const state = prepare(input, rally ? 'LAND' : 'GLOBE', mode);
  function cast() {
    let total = 0;
    for (const ray of rays) total += state.surface.raycast(ray).distance;
    return total;
  }
  const checksum = cast();
  const start = performance.now();
  let sum = 0;
  for (let i = 0; i < 10; i++) sum += cast();
  const rayUs = ((performance.now() - start) * 1000) / (10 * rays.length);
  assert.ok(Number.isFinite(sum) && checksum > 0);
  const residentMiB = retained() - base;
  // Keep the game output and query handle alive across collection.
  assert.ok(state.rendered);
  if (state.model) assert.deepEqual(state.model.stats(), { meshes: 1, indices: 1 });
  const result = { drawMs: state.drawMs, readyMs: state.readyMs, rayUs, residentMiB, checksum };
  // Keep the packed game or detached scene, release terrain access.
  // Leave the borrowed handle reachable to catch accidental array retention.
  if (state.model) state.model.dispose();
  else {
    state.surface = null;
    state.rendered.projectionTargets?.clear();
  }
  result.releasedMiB = retained() - base;
  assert.ok(state.rendered);
  if (state.model) assert.throws(() => state.surface.raycast(rays[0]), { code: 'API-E004' });
  return result;
}

if (process.argv[2] === '--worker') {
  console.log(JSON.stringify(measure(process.argv[3], process.argv[4])));
} else {
  console.log(process.version, process.platform, process.arch);
  for (const game of process.argv.includes('--lumen') ? ['dustline', 'lumen'] : ['dustline']) {
    const results = { capture: [], model: [] };
    for (let i = 0; i < 5; i++) {
      for (const mode of i % 2 ? ['model', 'capture'] : ['capture', 'model']) {
        const row = JSON.parse(
          execFileSync(
            process.execPath,
            ['--expose-gc', '--import', 'tsx', process.argv[1], '--worker', game, mode],
            { encoding: 'utf8' },
          ),
        );
        results[mode].push(row);
        console.log(game, mode, i + 1, JSON.stringify(row));
      }
    }
    const all = [...results.capture, ...results.model];
    assert.ok(all.every((r) => r.checksum === all[0].checksum));
    for (const [mode, rows] of Object.entries(results)) {
      const medians = Object.fromEntries(
        Object.keys(rows[0]).map((k) => [k, rows.map((r) => r[k]).sort((a, b) => a - b)[2]]),
      );
      console.log('median', game, mode, JSON.stringify(medians));
    }
  }
}
