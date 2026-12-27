import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { combineSolids, solidBuffers } from '../../src/geometry/solids/index.ts';
import { fork, examples as forks } from '../nonconvex-intersection/cases.mjs';
import { block } from '../nonconvex-intersection/nested.mjs';
import { number } from '../tetra-section/section.mjs';
import { examples, plate, wedgeSource } from './cases.mjs';
import { combine, counterbore, glbFor, solid, value } from './library.mjs';

const a = solid(plate);
const u = solid(fork);
async function verify(s) {
  if (!s.faces.length) {
    assert.equal(value(solidBuffers(s)).positions.length, 0);
    return;
  }
  const glb = glbFor(s);
  const { issues } = await validator.validateBytes(glb);
  assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages));
  return glb;
}
for (const [id, , source, parts] of forks) {
  const result = combine('intersect', u, solid(source));
  assert.equal(result.shells.length, parts.length);
  assert.equal(
    number(result.volume),
    parts.reduce((s, n) => s + n, 0),
  );
  await verify(result);
  console.log(id, number(result.volume));
}
const wedge = solid(wedgeSource);
for (const op of ['difference', 'intersect']) await verify(combine(op, u, wedge));
assert(!combineSolids('union', u, wedge).ok);
for (const [id, , source, volume] of examples) {
  const b = solid(source);
  const expected = volume ?? number(b.volume);
  for (const [op, v] of [
    ['intersect', expected],
    ['union', 32 + number(b.volume) - expected],
    ['difference', 32 - expected],
  ]) {
    const result = combine(op, a, b);
    assert(Math.abs(number(result.volume) - v) < 1e-10);
    await verify(result);
  }
  console.log(id, 'passed');
}
const [drilled, tool] = counterbore();
for (const op of ['difference', 'intersect', 'union']) {
  const r = combine(op, drilled, tool);
  const glb = await verify(r);
  console.log(
    'counterbore',
    op,
    r.faces.length,
    'exact triangles',
    value(solidBuffers(r)).bones.length / 3,
    'emitted',
  );
  if (process.argv[2] && op === 'difference') await writeFile(process.argv[2], glb);
}
let count = 0;
for (let x = -4; x <= 2; x++)
  for (let y = -4; y <= 2; y++)
    for (let z = -2; z <= 2; z++) {
      const b = solid(block(x, y, z, 2, 2, 2));
      const sizes = [
        Math.min(2, x + 2) - Math.max(-2, x),
        Math.min(2, y + 2) - Math.max(-2, y),
        Math.min(2, z + 2) - Math.max(0, z),
      ];
      const common = sizes.reduce((p, k) => p * k, 1);
      for (const [op, v] of [
        ['intersect', common],
        ['union', 40 - common],
        ['difference', 32 - common],
      ]) {
        const r = combineSolids(op, a, b);
        if (op === 'union' && sizes.filter((k) => k === 0).length >= 2) assert.equal(r.ok, false);
        else assert.equal(number(value(r).volume), v);
      }
      count++;
    }
console.log(count, 'library box placements passed');
