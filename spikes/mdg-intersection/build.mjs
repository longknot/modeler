import { readFile, writeFile } from 'node:fs/promises';
import { compileGeometry, exportGLB } from '../../src/index.ts';
import { solid } from '../convex-intersection/intersect.mjs';
import { cartesian } from '../folded-seam/fold.mjs';
import { number } from '../tetra-section/section.mjs';
import { adapt, cut } from './adapter.mjs';
const here = (file) => new URL(file, import.meta.url);
const read = (file) => readFile(here(file), 'utf8');
function snapshot(source, time = 0) {
  const out = compileGeometry(source, { time });
  if (!out.ok) throw Error(JSON.stringify(out.diagnostics));
  return out.geometry;
}
function pack(mesh, g) {
  return {
    vertices: mesh.vertices.map(cartesian),
    faces: mesh.faces.map((t, i) => [...t, g?.materialIds[i] ?? 0]),
    colors: g?.materials.map((m) => m.baseColor) ?? [[0.55, 0.69, 0.76]],
    volume: number(mesh.volume),
  };
}
const source = await read('banded.mdg');
const a = snapshot(source);
const diamond = await read('cutter.mdg');
const moving = await read('moving.mdg');
const examples = {};
for (const [id, title, mdg, time] of [
  ['banded', 'Diamond prism', diamond, 0],
  ['half', 'Moving prism · 0.5 s', moving, 0.5],
  ['far', 'Moving prism · 1.0 s', moving, 1],
  ['taper', 'Tapered prism', diamond.replace('z 6', 'z 6 s .5'), 0],
]) {
  const b = snapshot(mdg, time);
  const r = cut(a, b);
  const bytes = exportGLB(r.buffers);
  if (id === 'banded') await writeFile(here('banded.glb'), bytes);
  examples[id] = {
    title,
    mdg,
    b: pack(solid(adapt(b)), b),
    clean: pack(r.clean),
    cut: pack(r, r.buffers),
    file: Buffer.from(bytes).toString('base64'),
  };
}
const data = { a: pack(solid(adapt(a)), a), source, examples };
const html = (await read('template.html')).replace(
  '/*SCRIPT*/',
  () => `const data = ${JSON.stringify(data).replaceAll('<', '\\u003c')};\n`,
);
await writeFile(here('index.html'), html.replace('/*VIEWER*/', await read('viewer.mjs')));
