import { readFile, writeFile } from 'node:fs/promises';
import { exportGLB } from '../../src/index.ts';
import { cartesian } from '../folded-seam/fold.mjs';
import { number } from '../tetra-section/section.mjs';
import { examples, fork } from './cases.mjs';
import { draw } from './draw.mjs';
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
async function page(name, template, code, script) {
  const html = (await read(template)).replace('/*CSS*/', await read('viewer.css'));
  const viewer = await read(script);
  await writeFile(
    here(name),
    html.replace('/*SCRIPT*/', () => `${code}\n${draw.toString()}\n${viewer}`),
  );
}
const data = JSON.stringify({ fork, cases }).replaceAll('<', '\\u003c');
await page('index.html', 'template.html', `const data=${data};`, 'viewer.mjs');
const cuts = {};
for (const id of ['vase-cut', 'horizontal', 'upper', 'oblique', 'cylinder', 'crossed']) {
  cuts[id] = (await readFile(here(`${id}.glb`))).toString('base64');
}
await page(
  'vase.html',
  'vase-template.html',
  `const cuts=${JSON.stringify(cuts)};`,
  'vase-view.mjs',
);
