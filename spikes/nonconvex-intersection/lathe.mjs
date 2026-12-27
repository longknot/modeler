// Optional experiment. The supplied MDG stays untouched.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { exportGLB } from '../../src/index.ts';
import { resolveMaterial } from '../../src/materials/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { addFraction } from '../face-subdivision/sum.mjs';
import { cartesian, gcd, point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { auditShell, emit, number } from '../tetra-section/section.mjs';
import { checkComplement, checkRing } from './annulus.mjs';
import { inside, operand, orient, output, partition } from './intersect.mjs';
import { closedLathe } from './sweep.mjs';

const here = (name) => new URL(name, import.meta.url);
const source = await readFile(process.argv[2], 'utf8');
const input = stream(source.replace('startshape SCENE', 'startshape VASE'));
assert.equal(input.commands.length, 96);
const vase = closedLathe(input);
assert.equal(vase.faces.length, 20544);
function paint(m, rgb) {
  m.buffers.materialIds = new Uint32Array(m.faces.length);
  m.buffers.materials = [resolveMaterial({ glossiness: 0.62, metallicity: 0.08 }, [...rgb, 1])];
  return m;
}
paint(vase, [0.12, 0.65, 0.63]);
const rounded = emit(
  vase.vertices,
  [{ skin: vase.faces, cap: [], volume: vase.volume }],
  vase.volume,
);
assert(rounded.ok, rounded.issue);
assert.equal(inside(point([0, 1, 0]), vase), false);
assert.equal(inside(point([0, 0.08, 0]), vase), true);
console.log('Lathe', vase.vertices.length, vase.faces.length, number(vase.volume), vase.maxShift);

// +90 degrees around X, then a dyadic translation. Preserve the exact
// positions, face order and normals for interpolation on the second vase.
function crossed() {
  const vertices = vase.vertices.map(([x, y, z, w]) => {
    const p = [64n * x + 99n * w, -64n * z + 60n * w, 64n * y - 63n * w, 64n * w];
    const divisor = p.reduce(gcd, 0n);
    return p.map((v) => v / divisor);
  });
  const buffers = structuredClone(vase.buffers);
  for (let i = 0; i < buffers.normals.length; i += 3) {
    const y = buffers.normals[i + 1];
    buffers.normals[i + 1] = -buffers.normals[i + 2];
    buffers.normals[i + 2] = y;
  }
  for (const [i, t] of vase.original.entries())
    for (const [k, j] of t.entries()) buffers.positions.set(cartesian(vertices[j]), 12 * i + 4 * k);
  const second = orient(vertices, vase.original);
  assert.deepEqual(second.volume, vase.volume);
  return paint({ ...second, original: vase.original, buffers }, [0.97, 0.37, 0.075]);
}

const options = process.argv.slice(3);
const modes = ['vase-cut', 'horizontal', 'upper', 'oblique', 'cylinder', 'crossed'];
const selected = options.includes('--all')
  ? modes
  : modes.filter((m) => options.includes(`--${m}`));
if (!selected.length) selected.push('vase-cut');
if (selected.includes('horizontal') && !selected.includes('upper'))
  selected.splice(selected.indexOf('horizontal') + 1, 0, 'upper');
let lower;
for (const mode of selected) {
  const top = mode === 'upper';
  const name = mode === 'vase-cut' ? 'vase-cutter' : top ? 'horizontal' : mode;
  const mdg = mode === 'crossed' ? '' : await readFile(here(`${name}.mdg`), 'utf8');
  const cutter =
    mode === 'crossed' ? crossed() : operand(top ? mdg.replaceAll('y -1 ', 'y 4 ') : mdg);
  const stats = {};
  console.time(mode);
  const split = partition(vase, cutter, { stats });
  const result = split.select('intersect');
  assert.deepEqual(
    result.parts.map((p) => p.genus),
    mode === 'cylinder' ? [0, 0] : [top ? 1 : 0],
  );
  console.timeEnd(mode);
  assert.equal(result.parts.length, mode === 'cylinder' ? 2 : 1);
  assert(result.rounded.ok && result.rounded.maxPartError < 1e-6);
  assert(
    stats.pairTests < stats.allPairs && stats.rayTests < stats.allRayTriangles,
    JSON.stringify(stats),
  );
  console.log(stats, {
    volume: number(result.volume),
    genera: result.parts.map((p) => p.genus),
    triangles: result.faces.length,
    loops: result.loops,
    segments: result.seams.length,
    error: result.rounded.relativeError,
  });
  if (mode === 'vase-cut') {
    assert.equal(result.loops, 1);
    assert(
      result.seams
        .flat()
        .every((i) => 128n * result.vertices[i][2] === 15n * result.vertices[i][3]),
    );
  } else if (top || mode === 'horizontal') {
    checkRing(result, 8, 0, top);
    assert.equal(result.seams.length, 384);
    if (top && lower) checkComplement(lower, result, vase);
    if (!top) lower = result;
  } else if (mode === 'oblique') checkRing(result, 13, 2, false);
  else if (mode === 'cylinder') {
    assert.equal(result.loops, 4);
    assert(
      result.parts.some((p) => p.bounds[1][2] < 0) && result.parts.some((p) => p.bounds[0][2] > 0),
    );
  } else assert.equal(result.loops, 3);
  await validateExport(mode, result, cutter, 'intersect');
  if (mode === 'cylinder') {
    for (const [op, genus] of [
      ['difference', 2],
      ['union', 1],
    ]) {
      const selected = split.select(op);
      assert.deepEqual(selected.seams, result.seams);
      assert.deepEqual(
        selected.parts.map((p) => p.genus),
        [genus],
      );
      assert.deepEqual(
        addFraction(selected.volume, result.volume),
        op === 'union' ? addFraction(vase.volume, cutter.volume) : vase.volume,
      );
      assert(selected.rounded.ok && selected.rounded.maxPartError < 1e-6);
      console.log(op, selected.faces.length, 'triangles', number(selected.volume), 'volume');
      await validateExport(op, selected, cutter, op);
    }
  }
}

async function validateExport(mode, result, cutter, op) {
  const cut = output(result);
  const roundtrip = adapt(cut);
  assert.equal(roundtrip.vertices.length, result.vertices.length);
  const decoded = roundtrip.vertices.map(point);
  const ids = new Map(result.faces.map((t, i) => [t, i]));
  let sum = [0n, 1n];
  for (const part of result.parts) {
    const skin = part.skin.map((t) => roundtrip.faces[ids.get(t)]);
    sum = addFraction(sum, auditShell(decoded, skin, false, part.genus).volume);
  }
  assert.deepEqual(sum, result.rounded.volume);
  assert.deepEqual(new Set(cut.materialIds), new Set([0, 1]));
  const bytes = exportGLB(cut);
  const { issues } = await validator.validateBytes(bytes);
  assert.equal(
    issues.numErrors + issues.numWarnings,
    0,
    JSON.stringify(issues.messages.slice(0, 3)),
  );
  const exhaustive = options.includes('--verify');
  if (exhaustive || options.includes('--verify-audit')) {
    const label = exhaustive ? 'Exhaustive traversal and audit' : 'Exhaustive planar audit';
    console.time(label);
    const ref = partition(vase, cutter, { indexed: !exhaustive, indexAudit: false }).select(op);
    console.timeEnd(label);
    for (const field of ['volume', 'vertices', 'faces', 'seams', 'origins', 'discarded'])
      assert.deepEqual(result[field], ref[field], field);
    assert.deepEqual(exportGLB(output(ref)), bytes);
    console.log('Exact mesh, classifications and GLB match');
  }
  await writeFile(here(`${mode}.glb`), bytes);
  console.log('Validated GLB', bytes.length);
}
