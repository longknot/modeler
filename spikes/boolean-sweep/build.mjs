import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { load } from './bundle.mjs';
import { examples, trace } from './fixtures.mjs';

const file = (name) => new URL(name, import.meta.url);
const api = await load();
const figures = [];
const ring = (c) => c.points.map((p) => p.position.slice(0, 2));
await mkdir(file('examples/'), { recursive: true });
for (const [name, source] of examples) {
  const job = api.prepare(source);
  const production = api.production(job);
  const input = api.inputRings(job);
  const result = {};
  for (const m of api.methods) {
    const t = trace();
    const p = api.run(job, m, t);
    const rings = p.contours.map(ring);
    result[m] = {
      rings,
      points: rings.flat().length,
      components: p.polygonStarts.length,
      cap: p.cap,
      triangles: api.mesh(production, p).positions.length / 12,
      parts: t.edges.length,
      kept: t.edges.filter((e) => e.keep).length,
      stages: t.stages,
      maskCount: t.states?.length,
      bandCount: t.bands,
      strategy: t.strategy,
    };
  }
  figures.push({
    name,
    source,
    names: job.graph.names.map((s) => s.replace('SHAPE_', '')),
    input,
    result,
  });
  if (['Window', 'Nested drills', 'Variadic drills'].includes(name)) {
    await writeFile(file(`examples/${name.toLowerCase().replaceAll(' ', '-')}.mdg`), source);
  }
}
const read = (name) => readFile(file(name), 'utf8');
const timing = JSON.parse(await read('timings.json'));
const data = JSON.stringify({ figures, timing }, (_, v) =>
  typeof v === 'number' ? Number(v.toPrecision(10)) : v,
);
const app = await read('app.mjs');
const page = (await read('report.html')).replace(
  '/*script*/',
  () => `const data=${data.replaceAll('<', '\\u003c')};\n${app}`,
);
await writeFile(file('index.html'), page);
console.log('Offline report', page.length, 'characters.');
