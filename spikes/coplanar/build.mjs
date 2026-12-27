import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { combineSolids } from '../../src/geometry/solids/index.ts';
import { cartesian } from '../folded-seam/fold.mjs';
import { fork } from '../nonconvex-intersection/cases.mjs';
import { decode } from '../nonconvex-intersection/decode.mjs';
import { draw } from '../nonconvex-intersection/draw.mjs';
import { operand } from '../nonconvex-intersection/intersect.mjs';
import { block } from '../nonconvex-intersection/nested.mjs';
import { number } from '../tetra-section/section.mjs';
import { partition } from './boolean.mjs';
import { examples, plate, wedgeSource } from './cases.mjs';
import { combine, counterbore, glbFor, solid, value } from './library.mjs';

function diagram(fragments, axis) {
  const faces = [];
  let area = 0;
  for (const {
    points,
    input,
    occupancy: [minus, plus],
  } of fragments) {
    if (!points.every((p) => p[axis] === 2n * p[3])) continue;
    const tri = points.map((p) => {
      const [x, y, z] = cartesian(p);
      return axis === 0 ? [y, z, 0] : [x, y, 0];
    });
    const [[a, b], [c, d], [e, f]] = tri;
    const det = (c - a) * (f - b) - (d - b) * (e - a);
    if (det < 0) tri.reverse();
    const shared = (minus ^ plus) === 3;
    if (shared) area += Math.abs(det) / 2;
    faces.push([shared ? 2 : input, ...tri]);
  }
  assert(area > 0);
  return { faces, area, plane: axis === 0 ? 'x = 2' : 'z = 2' };
}

const data = {};
const a = operand(plate);
const extra = [
  ['point', 'Point contact', block(2, 2, 2, 2, 2, 2)],
  ['edge', 'Edge contact', block(2, 2, 0, 2, 2, 2)],
  ['mixed', 'Cut and edge contact', wedgeSource],
];
for (const [id, title, source] of [...examples, ...extra]) {
  const inputs = [id === 'mixed' ? operand(fork) : a, operand(source)];
  const plan = partition(...inputs);
  const pair = [solid(id === 'mixed' ? fork : plate), solid(source)];
  const contacts = [
    ...plan.contacts.point.map((p) => [cartesian(p)]),
    ...plan.contacts.edge.map((line) => line.map(cartesian)),
  ];
  const top = contacts.length
    ? {
        faces: inputs.flatMap((m, input) => m.triangles.map((t) => [input, ...t.map(cartesian)])),
        contacts,
      }
    : diagram(plan.fragments, id === 'adjacent' ? 0 : 2);
  const results = {};
  for (const op of ['intersect', 'union', 'difference']) {
    const actual = combineSolids(op, ...pair);
    if (contacts.length && op === 'union') {
      assert(!actual.ok);
      const kind = id === 'point' ? 'point' : 'edge';
      assert.throws(() => plan.select(op), new RegExp(`non-manifold ${kind} contact`));
      results[op] = { issue: `Non-manifold ${kind} contact` };
      continue;
    }
    const r = plan.select(op);
    const result = value(actual);
    const volume = number(result.volume);
    assert(Math.abs(volume - number(r.volume)) < 1e-10);
    const glb = result.faces.length ? Buffer.from(glbFor(result)).toString('base64') : null;
    if (glb) {
      const decoded = decode(glb);
      assert.equal(decoded.faces.length, result.faces.length);
      assert(Math.abs(decoded.volume - volume) < 1e-5);
      assert.equal(decoded.loops, r.loops);
    }
    results[op] = { glb, volume, loops: r.loops };
  }
  data[id] = { title, top, results, opposed: plan.stats.opposedCells > 0 };
}
const step = counterbore();
const results = {};
for (const op of ['intersect', 'union', 'difference']) {
  const result = combine(op, ...step);
  const glb = Buffer.from(glbFor(result)).toString('base64');
  const volume = number(result.volume);
  assert(Math.abs(decode(glb).volume - volume) < 1e-5);
  results[op] = { glb, volume, exactCount: result.faces.length };
}
data.counterbore = { title: 'Stepped counterbore', top: { previous: true }, results };
const here = (file) => new URL(file, import.meta.url);
const read = (file) => readFile(here(file), 'utf8');
const template = await read('template.html');
const css = await read('../nonconvex-intersection/viewer.css');
const viewer = await read('viewer.mjs');
const source = JSON.stringify(data).replaceAll('<', '\\u003c');
const script = `const data=${source};\n${decode.toString()}\n${draw.toString()}\n${viewer}`;
await writeFile(
  here('index.html'),
  template.replace('/*CSS*/', css).replace('/*SCRIPT*/', () => script),
);
