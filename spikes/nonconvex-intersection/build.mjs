import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { exportGLB } from '../../src/index.ts';
import { cartesian, point } from '../folded-seam/fold.mjs';
import { number } from '../tetra-section/section.mjs';
import { examples, fork } from './cases.mjs';
import { decode } from './decode.mjs';
import { draw } from './draw.mjs';
import { auditComponents, intersect, operand, output } from './intersect.mjs';
import { nestedCases } from './nested.mjs';
const here = (file) => new URL(file, import.meta.url);
const read = (file) => readFile(here(file), 'utf8');
// Read positions back from the actual GLB. Attribute seams may have
// different indices even when the Float32 coordinates are identical.
function decodedShells(glb) {
  const vertices = [];
  const ids = new Map();
  const triangles = decode(glb).faces.map((t) =>
    t.slice(1).map((p) => {
      const key = p.join();
      if (!ids.has(key)) {
        ids.set(key, vertices.length);
        vertices.push(point(p));
      }
      return ids.get(key);
    }),
  );
  return auditComponents(vertices, triangles);
}
function topology(glb) {
  return decodedShells(glb).map((p) => p.genus);
}
const a = operand(fork);
const cases = {};
for (const [id, title, source] of examples) {
  const r = intersect(a, operand(source));
  const bytes = exportGLB(output(r));
  const glb = Buffer.from(bytes).toString('base64');
  const genera = topology(glb);
  assert.deepEqual(
    genera,
    r.parts.map((p) => p.genus),
  );
  if (['fork-cut', 'mixed', 'double', 'frames'].includes(id))
    await writeFile(here(`${id}.glb`), bytes);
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
    glb,
    genera,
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
for (const id of [
  'vase-cut',
  'horizontal',
  'upper',
  'oblique',
  'cylinder',
  'difference',
  'union',
  'crossed',
]) {
  const glb = (await readFile(here(`${id}.glb`))).toString('base64');
  cuts[id] = { glb, genera: topology(glb) };
}
await page(
  'vase.html',
  'vase-template.html',
  `const cuts=${JSON.stringify(cuts)};\n${decode.toString()}`,
  'vase-view.mjs',
);

const stages = {};
for (const { id, title, full, half } of nestedCases()) {
  const files = [];
  for (const result of [full, half]) {
    const glb = Buffer.from(exportGLB(output(result))).toString('base64');
    const signature = (p) => [p.depth, p.parent, p.genus, p.volume];
    assert.deepEqual(decodedShells(glb).map(signature), result.parts.map(signature));
    files.push(glb);
  }
  // The symmetry cut opens every cavity, leaving one skin per solid.
  const owner = new Map();
  half.parts.forEach(({ skin }, i) => {
    for (const t of skin) owner.set(t, i);
  });
  const faces = half.faces.map((t) => [owner.get(t), ...t.map((j) => cartesian(half.vertices[j]))]);
  const section = faces.filter((_, i) => half.origins[i].input === 1);
  stages[id] = {
    title,
    faces,
    section,
    files,
    volumes: full.parts.map((p) => number(p.volume)),
    total: number(full.volume),
    solids: full.solids.length,
  };
}
await page(
  'nested.html',
  'nested-template.html',
  `const stages=${JSON.stringify(stages)};`,
  'nested-view.mjs',
);
