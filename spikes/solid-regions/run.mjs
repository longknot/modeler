import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ready, run } from './control.mjs';
const { compileGeometry, exportGLB } = await import('../../src/index.ts');
ready();

const fixtures = ['flange', 'manifold', 'shadows'].map((name) => ({
  name,
  source: readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'),
}));
const modes = ['native', 'stars', 'regions', 'stream', 'guarded'];
function compile(fixture, mode, stats) {
  const started = performance.now();
  const result = run(mode, () => compileGeometry(fixture.source), stats);
  const ms = performance.now() - started;
  assert(result.ok, JSON.stringify(result.diagnostics));
  const glb = exportGLB(result.geometry);
  fixture.reference ??= glb;
  assert.deepEqual(glb, fixture.reference);
  return ms;
}
function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const mid = Math.floor(values.length / 2);
  return (sorted[mid] + sorted[values.length - 1 - mid]) / 2;
}
const rounds = Number(process.argv[2] ?? 10);
assert(
  Number.isInteger(rounds) && rounds >= 0 && rounds % 10 === 0,
  'Use a multiple of ten rounds',
);
for (const fixture of fixtures) {
  const { name } = fixture;
  for (const mode of modes) {
    // Collect counters separately. Verify outputs even on warm-up runs.
    const stats = {
      fragments: 0,
      components: 0,
      fallback: 0,
      samples: 0,
      rays: 0,
      guards: 0,
      guardMs: 0,
      probes: 0,
      bridges: 0,
      peak: 0,
      graphMs: 0,
      classifyMs: 0,
    };
    compile(fixture, mode, stats);
    if (mode === 'native' || mode === 'stream' || mode === 'guarded')
      stats.fragments = stats.samples;
    if (mode === 'stream' || mode === 'guarded') stats.classifyMs -= stats.graphMs;
    fixture.fragments ??= stats.fragments;
    assert.equal(stats.fragments, fixture.fragments);
    assert(stats.fragments > 0);
    if (mode !== 'native') assert(stats.rays < stats.fragments);
    if (mode === 'guarded') assert(stats.guards > 0);
    if (mode === 'regions') assert(stats.bridges > 0);
    if (mode === 'stars' || mode === 'regions') {
      assert(stats.components > 0 && stats.components <= stats.samples);
      assert(stats.samples < stats.fragments);
    }
    console.log(JSON.stringify({ name, mode, ...stats, bytes: fixture.reference.length }));
  }
}
if (rounds) {
  const times = new Map(
    fixtures.map((fixture) => [fixture, new Map(modes.map((mode) => [mode, []]))]),
  );
  for (let i = 0; i < rounds; i++) {
    // Each variant occupies each position twice, once in each direction.
    const offset = Math.floor(i / 2);
    const order = modes.map((_, j) => modes[(offset + j) % modes.length]);
    if (i % 2) order.reverse();
    for (const mode of order)
      for (const fixture of fixtures) times.get(fixture).get(mode).push(compile(fixture, mode));
  }
  for (const [fixture, rows] of times) {
    for (const [mode, values] of rows) {
      console.log(
        JSON.stringify({ name: fixture.name, mode, medianMs: median(values), ms: values }),
      );
    }
  }
}
