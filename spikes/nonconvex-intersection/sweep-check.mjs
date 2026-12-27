import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { auditShell, number } from '../tetra-section/section.mjs';
import { checkComplement, checkRing } from './annulus.mjs';
import { intersect, operand } from './intersect.mjs';
import { closedLathe } from './sweep.mjs';

// A straight-sided cup with a known polygonal cross-section. Use a
// different step count, radius and profile from the gallery.
const n = 16;
const r = 1.25;
const cup = `startshape CUP
rule CUP {
  MOVETO {x ${r}}
  ${n}*{} LINETO(WALL) {ry -${180 / n} z ${2 * r * Math.sin(Math.PI / n)} ry -${180 / n}}
}
rule WALL {
  x -${r}
  VERTEX {}
  VERTEX {x .75}
  VERTEX {x .75 y 2}
  VERTEX {x .625 y 2}
  VERTEX {x .625 y .125}
  VERTEX {y .125}
}`;
const m = closedLathe(stream(cup));
assert.throws(() => closedLathe(stream(cup.replace('16*', '15*'))), /closure/);
// Two disjoint pairs of pinches can mimic the Euler characteristic of
// the upper piece. Neither edge incidence nor the count alone sees this.
const pinched = structuredClone(m.faces);
const used = new Set();
for (let pair = 0; pair < 2; pair++) {
  const choose = () => {
    const i = pinched.flat().find((v) => !used.has(v));
    assert(i !== undefined);
    let star = new Set([i]);
    for (let depth = 0; depth < 2; depth++)
      star = new Set(pinched.filter((t) => t.some((v) => star.has(v))).flat());
    for (const v of star) used.add(v);
    return i;
  };
  const i = choose();
  const j = choose();
  for (const t of pinched) if (t.includes(j)) t[t.indexOf(j)] = i;
}
assert.throws(() => auditShell(m.vertices, pinched, false, 1), /pinched vertex/);
const area = (n / 2) * Math.sin((2 * Math.PI) / n);
const wall = area * (0.75 ** 2 - 0.625 ** 2);
const floor = area * 0.625 ** 2 * 0.125;
assert(Math.abs(number(m.volume) - (2 * wall + floor)) < 1e-12);
const slab = await readFile(new URL('horizontal.mdg', import.meta.url), 'utf8');
const parts = [];
for (const genus of [0, 1]) {
  const cutter = operand(genus ? slab.replaceAll('y -1 ', 'y 4 ') : slab);
  const result = intersect(m, cutter);
  assert.deepEqual(
    result.parts.map((p) => p.genus),
    [genus],
  );
  checkRing(result, 8, 0, !!genus);
  assert(Math.abs(number(result.volume) - wall - (genus ? 0 : floor)) < 1e-12);
  assert.deepEqual(result, intersect(m, cutter, { indexed: false }));
  assert.deepEqual(result.volume, intersect(cutter, m).volume);
  if (genus) assert.throws(() => auditShell(result.vertices, result.faces, false), /Euler/);
  parts.push(result);
}
checkComplement(...parts, m);
console.log(
  'Closed sweep, annular caps, exact complement, analytic volumes and operand swaps passed',
);
