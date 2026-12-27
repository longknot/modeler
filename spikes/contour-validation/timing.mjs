import { contours, models, profiles } from './fixtures.mjs';
import { defaultCount, edgesOf, inspect, methods } from './spatial.mjs';

const round = (value) => Number(value.toPrecision(5));
function stats(samples) {
  samples.sort((a, b) => a - b);
  const at = (q) => round(samples[Math.floor(q * samples.length)]);
  return { median: at(0.5), q1: at(0.25), q3: at(0.75) };
}

export function run(reference, probe, { rounds = 9, target = 10, reverse = false } = {}) {
  let sink = 0;
  function compare(fn) {
    const batches = methods.map(() => 1);
    const samples = methods.map(() => []);
    // Keep clock and method switching outside the repeated inner work.
    function batch(i) {
      const engine = methods[i] === 'all' ? reference : probe;
      engine.select(methods[i]);
      const n = batches[i];
      const start = performance.now();
      for (let j = 0; j < n; j++) sink += fn(engine);
      return performance.now() - start;
    }
    for (let i = 0; i < methods.length; i++) {
      let elapsed = batch(i);
      while (elapsed < target / 3 && batches[i] < 16384) {
        batches[i] *= 2;
        elapsed = batch(i);
      }
      batches[i] = Math.max(1, Math.round((batches[i] * target) / Math.max(0.1, elapsed)));
    }
    for (let r = 0; r < rounds + 2; r++) {
      for (let k = 0; k < methods.length; k++) {
        const i = (r + (r % 2 ? methods.length - 1 - k : k)) % methods.length;
        const ms = batch(i);
        if (r >= 2) samples[i].push(ms / batches[i]);
      }
    }
    return Object.fromEntries(methods.map((method, i) => [method, stats(samples[i])]));
  }
  const classification = [];
  const compilation = [];
  const shapes = profiles();
  const sources = models.slice();
  if (reverse) {
    shapes.reverse();
    sources.reverse();
  }
  // Warm both independent engine bundles equally before recording either.
  for (let i = 0; i < 60; i++) {
    probe.select(methods[1 + (i % (methods.length - 1))]);
    const source = models[i % 2].source;
    for (const engine of [reference, probe]) {
      const output = engine.compileGeometry(source);
      if (!output.ok) throw Error(JSON.stringify(output.diagnostics));
      sink += output.geometry.positions.length;
    }
  }
  for (const { name, rings } of shapes) {
    const input = contours(rings);
    const edges = edgesOf(rings);
    const counts = Object.fromEntries(methods.map((m) => [m, inspect(m, edges)]));
    const time = compare((engine) => engine.classifiedPolygons(input).length);
    classification.push({ name, n: edges.length, bands: defaultCount(edges.length), counts, time });
    console.log(name, ...methods.map((m) => time[m].median));
  }
  for (const { name, source } of sources) {
    const time = compare((engine) => {
      const output = engine.compileGeometry(source);
      if (!output.ok) throw Error(JSON.stringify(output.diagnostics));
      return output.geometry.positions.length;
    });
    compilation.push({ name, time });
    console.log(name, ...methods.map((m) => time[m].median));
  }
  if (!sink) throw Error('Missing outputs');
  return { rounds, target, reverse, methods, unit: 'ms', classification, compilation };
}
