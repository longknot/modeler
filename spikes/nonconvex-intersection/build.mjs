import { readFile, writeFile } from 'node:fs/promises';
import { exportGLB } from '../../src/index.ts';
import { cartesian } from '../folded-seam/fold.mjs';
import { number } from '../tetra-section/section.mjs';
import { examples, fork } from './cases.mjs';
import { intersect, operand, output } from './intersect.mjs';
const here = (file) => new URL(file, import.meta.url);
const read = (file) => readFile(here(file), 'utf8');
const a = operand(fork);
const cases = {};
for (const [id, title, source] of examples) {
  const r = intersect(a, operand(source));
  const bytes = exportGLB(output(r));
  if (id === 'fork-cut') await writeFile(here('fork-cut.glb'), bytes);
  const kept = r.faces.map((t, i) => [
    r.origins[i].input,
    ...t.map((j) => cartesian(r.vertices[j])),
  ]);
  const discarded = r.discarded.map(({ input, points }) => [input + 2, ...points.map(cartesian)]);
  cases[id] = {
    title,
    source,
    kept,
    discarded,
    loops: r.loops,
    segments: r.seams.length,
    parts: r.parts.map((p) => number(p.volume)),
    glb: Buffer.from(bytes).toString('base64'),
  };
}
const data = JSON.stringify({ fork, cases }).replaceAll('<', '\\u003c');
const viewer = await read('viewer.mjs');
await writeFile(
  here('index.html'),
  (await read('template.html')).replace('/*SCRIPT*/', () => `const data=${data};\n${viewer}`),
);
