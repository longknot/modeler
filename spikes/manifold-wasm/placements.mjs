import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { rounded } from '../../src/geometry/clipping/rational.ts';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { combineSolids, prepareSolid, solidBuffers } from '../../src/geometry/solids/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { cases, source } from '../solid-placements/cases.mjs';
import { bridge } from './adapter.mjs';
import { audit } from './audit.mjs';

const dir = resolve(process.argv[2]);
assert.equal(JSON.parse(readFileSync(resolve(dir, 'package.json'))).version, '3.4.0');
const { default: Module } = await import(pathToFileURL(resolve(dir, 'manifold.js')));
const wasm = await Module();
wasm.setup();
const adapter = bridge(wasm, { allowEmpty: true });
function prepare(shape, pose) {
  const built = buildIntermediateGeometry(stream(source(shape, pose)));
  assert(built.ok);
  const mesh = built.mesh;
  const native = prepareSolid(mesh);
  assert(native.ok);
  // Give the unmaterialed operands distinct tags for the scene adapter.
  assert.equal(mesh.materialTable.length, 0);
  assert(mesh.materialIds.every((id) => id === 0xffffffff));
  const solid = adapter.prepare({
    ...mesh,
    materialTable: [{ baseColor: [1, 1, 1, 1] }],
    materialIds: mesh.materialIds.map(() => 0),
  });
  return { native: native.value, solid };
}
function compare(op, a, b) {
  const exact = combineSolids(op, a.native, b.native);
  const native = {};
  if (exact.ok) {
    native.volume = rounded(...exact.value.volume);
    native.shells = exact.value.shells.map((s) => [s.depth, s.genus]).sort();
    const out = solidBuffers(exact.value);
    if (out.ok) native.faces = out.value.positions.length / 12;
    else native.conversion = out.diagnostics[0].code;
  } else native.construction = exact.diagnostics[0].code;
  const result = { native };
  const solid = adapter.combine(op, a.solid, b.solid);
  result.faces = solid.numTri();
  result.volume = solid.volume();
  assert(Number.isFinite(result.volume));
  assert.equal(solid.isEmpty(), result.faces === 0);
  if (!result.faces) {
    assert.equal(result.volume, 0);
    return { ...result, shells: [], emittedVolume: 0 };
  }
  let buffers;
  try {
    buffers = adapter.buffers(solid, {
      scale: 1,
      position: [0, 0, 0],
      orientation: [0, 0, 0, 1],
    });
  } catch (e) {
    if (!(e instanceof assert.AssertionError) || e.message !== 'Zero geometric normal on export')
      throw e;
    return { ...result, error: e.message };
  }
  assert.equal(buffers.positions.length, 12 * result.faces);
  const { shells, exactVolumeRounded, error, badNormals } = audit(buffers);
  return { ...result, shells, emittedVolume: exactVolumeRounded, error, badNormals };
}
const selected = cases.filter(
  ({ id }) => !process.argv[3] || id === process.argv[3] || id.startsWith(`${process.argv[3]}/`),
);
assert(selected.length);
for (const { id, a, b, pose } of selected) {
  try {
    const x = prepare(a, '');
    const y = prepare(b, pose);
    const volumes = [x.solid.volume(), y.solid.volume()];
    const results = {
      intersection: compare('intersect', x, y),
      union: compare('union', x, y),
      ab: compare('difference', x, y),
      ba: compare('difference', y, x),
    };
    console.log(JSON.stringify({ id, volumes, results }));
  } finally {
    adapter.dispose();
  }
}
