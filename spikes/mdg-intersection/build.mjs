import { readFile, writeFile } from 'node:fs/promises';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { compileGeometry, exportGLB } from '../../src/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { solid } from '../convex-intersection/intersect.mjs';
import { cartesian } from '../folded-seam/fold.mjs';
import { number } from '../tetra-section/section.mjs';
import { adapt, cut, cutProfiles, profileOperand } from './adapter.mjs';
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
function profile(mdg) {
  const captured = buildIntermediateGeometry(stream(mdg));
  if (!captured.ok) throw Error(JSON.stringify(captured.diagnostics));
  return profileOperand(captured.mesh);
}
const tilted = (await read('block.mdg')).replace('BLOCK {}', 'BLOCK {rx 27 ry 31}');
const cutter = profile(tilted);
const result = cutProfiles(profile(source), cutter);
const bytes = exportGLB(result.buffers);
await writeFile(here('tilted.glb'), bytes);
examples.tilted = {
  title: 'Tilted block · 27° / 31°',
  mdg: tilted,
  b: pack(cutter.solid, cutter.buffers),
  clean: pack(result.clean),
  cut: pack(result, result.buffers),
  file: Buffer.from(bytes).toString('base64'),
};
const data = { a: pack(solid(adapt(a)), a), source, examples };
const html = (await read('template.html')).replace(
  '/*SCRIPT*/',
  () => `const data = ${JSON.stringify(data).replaceAll('<', '\\u003c')};\n`,
);
await writeFile(here('index.html'), html.replace('/*VIEWER*/', await read('viewer.mjs')));
