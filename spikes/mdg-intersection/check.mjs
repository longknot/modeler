import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { expandGeometry } from '../../src/geometry/intermediate.ts';
import { compileGeometry, exportGLB } from '../../src/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { intersectSolids, measure, solid } from '../convex-intersection/intersect.mjs';
import { checkPair } from '../convex-intersection/verify.mjs';
import { cartesian, point } from '../folded-seam/fold.mjs';
import { auditShell, number } from '../tetra-section/section.mjs';
import { adapt, cut, cutProfiles, diagnose, diagnoseMesh, profileOperand } from './adapter.mjs';
const read = (name) => readFile(new URL(name, import.meta.url), 'utf8');
const [bands, diamond, block] = await Promise.all(
  ['banded.mdg', 'cutter.mdg', 'block.mdg'].map(read),
);
function compile(source) {
  const r = compileGeometry(source);
  assert(r.ok, JSON.stringify(r.diagnostics));
  return r.geometry;
}
const a = compile(bands);
const b = compile(diamond);
const plain = compile(block);
const A = adapt(a);
const B = adapt(b);
assert.equal(a.bones.length, 60);
assert.equal(A.vertices.length, 12);
assert.equal(A.faces.length, 20);
assert.equal(solid(A).planes.length, 6);
assert.equal(adapt(plain).vertices.length, 8);
assert.equal(B.vertices.length, 8);
assert.deepEqual(checkPair({ a: A, b: B, expected: 112 }).volume, [112n, 1n]);
const result = cut(a, b);
assert.deepEqual(result, cut(a, b));
assert.deepEqual([a, b], [compile(bands), compile(diamond)]);
assert.deepEqual(result.volume, [112n, 1n]);
assert.deepEqual(auditShell(result.vertices, result.faces).volume, result.volume);
assert(result.faces.length > result.clean.faces.length);
assert(result.insertions > 0);
const { buffers: g } = result;
assert.equal(g.positions.length, result.faces.length * 12);
assert.equal(g.normals.length, result.faces.length * 9);
assert.equal(g.materialIds.length, result.faces.length);
assert(g.bones.every((x) => x === 0));
assert.deepEqual(g.materials, [...a.materials, ...b.materials]);
assert.deepEqual(new Set(g.materialIds), new Set([0, 1, 2]));
const owners = new Map();
for (const [i, t] of result.faces.entries()) {
  const { input, triangle } = result.origins[i];
  const source = [a, b][input];
  assert.deepEqual(g.materials[g.materialIds[i]], source.materials[source.materialIds[triangle]]);
  for (let j = 0; j < 3; j++) {
    const p = 12 * i + 4 * j;
    const n = 9 * i + 3 * j;
    const [x, y, z, w] = g.positions.subarray(p, p + 4);
    assert.equal(w, 1);
    assert(Math.abs(Math.hypot(...g.normals.subarray(n, n + 3)) - 1) < 1e-6);
    if (!input) {
      assert(z === 0 || g.materialIds[i] === (z < 0 ? 0 : 1));
      assert(Math.abs(g.weights[p] - (y + 3) / 6) < 1e-6);
      assert(Math.abs(g.weights[p + 1] - (x + 3) / 6) < 1e-6);
    } else assert.equal(Math.abs(x) + Math.abs(y), 4);
    if (!owners.has(t[j])) owners.set(t[j], new Set());
    owners.get(t[j]).add(g.materialIds[i]);
  }
}
assert([...owners.values()].some((s) => s.size === 3));
const glb = exportGLB(g);
const { issues } = await validator.validateBytes(glb);
assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages));
const dv = new DataView(glb.buffer, glb.byteOffset, glb.byteLength);
assert.equal(dv.getUint32(0, true), 0x46546c67);
const doc = JSON.parse(new TextDecoder().decode(glb.slice(20, 20 + dv.getUint32(12, true))));
assert.equal(doc.meshes[0].primitives.length, 3);
for (const primitive of doc.meshes[0].primitives) {
  const color = doc.materials[primitive.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3);
  const id = g.materials.findIndex((m) => m.baseColor.every((v, i) => v === color[i]));
  assert.equal(
    doc.accessors[primitive.indices].count,
    3 * g.materialIds.filter((n) => n === id).length,
  );
}
assert.deepEqual(
  doc.materials.map((m) => m.pbrMetallicRoughness.baseColorFactor.slice(0, 3)).sort(),
  g.materials.map((m) => m.baseColor).sort(),
);
assert.deepEqual(cut(b, a).volume, result.volume);
assert.deepEqual(cut(plain, a).volume, [144n, 1n]);
assert(cut(plain, a).origins.every((row) => row.input === 0));
const legacy = compile(diamond.replace(/MATERIAL \{.*\}/, ''));
assert(cut(a, legacy).buffers.materialIds.includes(0xffffffff));
assert.equal(cut(legacy, legacy).buffers.materialIds, undefined);
assert.equal(cut(a, compile(block.replace('BLOCK {}', 'BLOCK {x 10}'))).buffers, null);
// Re-index the emitted Float32 buffers. Edge pairing must still hold
// even when a rounded cap is no longer perfectly planar.
function roundTrip(result) {
  const mesh = adapt(result.buffers);
  assert.equal(mesh.vertices.length, result.vertices.length);
  const { volume } = auditShell(mesh.vertices.map(point), mesh.faces, false);
  assert.deepEqual(volume, result.rounded.volume);
}
roundTrip(result);
const moving = await read('moving.mdg');
const volumes = [];
for (const time of [0, 0.5, 1, 1.5, 2]) {
  const snapshot = compileGeometry(moving, { time });
  assert(snapshot.ok);
  const r = cut(a, snapshot.geometry);
  roundTrip(r);
  volumes.push(r.volume);
}
assert.deepEqual(
  volumes,
  [112n, 104n, 84n, 104n, 112n].map((n) => [n, 1n]),
);
const taper = compile(diamond.replace('z 6', 'z 6 s .5'));
const tapered = cut(a, taper);
roundTrip(tapered);
assert.deepEqual(tapered.volume, [72n, 1n]);
roundTrip(cut(a, compile(block.replace('BLOCK {}', 'BLOCK {rz 30}'))));
const duplicate = structuredClone(plain);
duplicate.positions[0] += 2 ** -21;
assert.equal(adapt(duplicate).vertices.length, 9);
assert.throws(() => solid(adapt(duplicate)));
assert.throws(() => adapt({ ...plain, positions: plain.positions.slice(1) }));
assert.throws(() => adapt({ ...a, materialIds: a.materialIds.map(() => 99) }));
assert.throws(() => adapt({ ...a, bones: a.bones.map(() => 1) }));
const tilted = block.replace('BLOCK {}', 'BLOCK {rx 27 ry 31}');
const rotated = compile(tilted);
assert.equal(adapt(rotated).vertices.length, 8);
assert.throws(() => solid(adapt(rotated)), /nonconvex/);
const row = diagnose(rotated);
assert(row.maxOutside > 0 && row.maxOutside < 1e-5);
assert.equal(diagnose(plain).maxOutside, 0);
const ball = compile('startshape S\nrule S { BALL {} }');
assert.throws(() => solid(adapt(ball)), /nonconvex/);
const sphere = diagnose(ball);
assert(sphere.straddled > 0 && sphere.maxOutside < 1e-5);
console.log('BALL fallback', sphere);
const hollow = compile(await read('../../test/fixtures/models/compound-hollow.mdg'));
assert.throws(() => solid(adapt(hollow)));
assert.throws(() => solid(adapt(compile('startshape S\nrule S {LINETO {z 2}}'))));
console.log(
  'Banded intersection',
  result.volume,
  'triangles',
  result.clean.faces.length,
  '→',
  result.faces.length,
  'seam insertions',
  result.insertions,
  'GLB bytes',
  glb.length,
);
console.log('Tilted block after Float32 conversion', row);

// Use the same exact plane-side predicates on the pre-conversion mesh.
const captured = buildIntermediateGeometry(stream(tilted));
assert(captured.ok);
const { positions: vertices, indices } = captured.mesh;
const faces = Array.from({ length: indices.length / 3 }, (_, i) => indices.slice(i * 3, i * 3 + 3));
const before = diagnoseMesh({ vertices, faces });
assert.equal(before.vertices, 8);
assert(before.maxOutside < 1e-13 && before.maxOutside < row.maxOutside);
assert.deepEqual(expandGeometry(captured.mesh), rotated);
console.log('Tilted block before Float32 conversion', before);

function prepared(source) {
  const r = buildIntermediateGeometry(stream(source));
  assert(r.ok);
  return profileOperand(r.mesh);
}
const placed = profileOperand(captured.mesh);
assert.equal(placed.solid.planes.length, 6);
assert(Math.abs(number(placed.solid.volume) - 144) < 1e-12);
const left = prepared(bands);
const compact = checkPair({ a: left.solid, b: placed.solid }, intersectSolids);
assert.equal(compact.vertices.length, 20);
assert.equal(compact.faces.length, 36);
assert(measure(compact).ok);
const tiltedCut = cutProfiles(left, placed);
assert.deepEqual(tiltedCut.volume, compact.volume);
assert.deepEqual(cutProfiles(placed, left).volume, compact.volume);
assert.deepEqual(tiltedCut.buffers.materials, [...a.materials, ...rotated.materials]);
assert.deepEqual(new Set(tiltedCut.buffers.materialIds), new Set([0, 1, 2]));
assert.equal(tiltedCut.faces.length, 116);
assert(tiltedCut.rounded.relativeError < 1e-8);
roundTrip(tiltedCut);
let maxDisplacement = 0;
for (const [i, id] of tiltedCut.faces.flat().entries()) {
  const delta = cartesian(tiltedCut.vertices[id]).map(
    (v, k) => v - tiltedCut.buffers.positions[4 * i + k],
  );
  maxDisplacement = Math.max(maxDisplacement, Math.hypot(...delta));
}
assert(maxDisplacement < 3e-7);
const tiltedGlb = exportGLB(tiltedCut.buffers);
const validation = await validator.validateBytes(tiltedGlb);
assert.equal(
  validation.issues.numErrors + validation.issues.numWarnings,
  0,
  JSON.stringify(validation.issues.messages),
);
console.log('Tilted intersection', {
  volume: number(tiltedCut.volume),
  triangles: tiltedCut.faces.length,
  relativeVolumeError: tiltedCut.rounded.relativeError,
  maxDisplacement,
  glbBytes: tiltedGlb.length,
});

// Diagnostic sweep. Input preparation must succeed even when a later
// triangulation or conversion cannot represent a very thin fragment.
if (process.argv.includes('--angles')) {
  for (const pose of [
    'ry 17 rz 56',
    'rx -35 ry 41 rz 12',
    'rz 45',
    'rx 90',
    'rz 90',
    'rx .000001 ry .000002',
  ]) {
    const operand = prepared(block.replace('BLOCK {}', `BLOCK {${pose}}`));
    assert.equal(operand.solid.planes.length, 6);
    let stage = 'compact intersection';
    try {
      const shape = intersectSolids({ a: left.solid, b: operand.solid }).steps.at(-1);
      const audit = measure(shape);
      console.log(pose, 'compact', number(shape.volume), audit.ok ? 'Float32 OK' : audit.issue);
      stage = 'material seams';
      const surface = cutProfiles(left, operand);
      roundTrip(surface);
      console.log(pose, stage, surface.faces.length, 'triangles');
    } catch (e) {
      if (!/^(Earcut did not preserve the face|Float32 vertex collapse)$/.test(e.message)) throw e;
      console.log(pose, stage, 'rejected', e.message);
    }
  }
}
