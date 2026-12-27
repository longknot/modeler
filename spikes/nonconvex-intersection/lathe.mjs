// Optional, model-specific topology experiment. The supplied MDG stays untouched.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import validator from 'gltf-validator';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { expandGeometry } from '../../src/geometry/intermediate.ts';
import { exportGLB } from '../../src/index.ts';
import { resolveMaterial } from '../../src/materials/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { point } from '../folded-seam/fold.mjs';
import { adapt } from '../mdg-intersection/adapter.mjs';
import { auditShell, emit, number } from '../tetra-section/section.mjs';
import { inside, intersect, operand, orient, output } from './intersect.mjs';

const source = await readFile(process.argv[2], 'utf8');
const input = stream(source.replace('startshape SCENE', 'startshape VASE'));
const { commands } = input;
assert(
  commands.length === 96 && commands.every((c) => c.kind === 'segment' && c.profile === 'MERIDIAN'),
);
const built = buildIntermediateGeometry(input);
assert(built.ok);
const m = built.mesh;
const edgeCounts = {};
for (const e of m.edges) edgeCounts[e.corners.length] = (edgeCounts[e.corners.length] ?? 0) + 1;
let repeated = 0;
for (let i = 0; i < m.indices.length; i += 3)
  if (new Set(m.indices.slice(i, i + 3)).size < 3) repeated++;
console.log('As emitted', {
  positions: m.positions.length,
  triangles: m.indices.length / 3,
  edgeCounts,
  repeated,
});

// Identify the intended ring using command order. Both axial endpoints
// of this particular meridian have radius 1 + local X = 0.
const ids = new Map();
const positions = [];
let maxShift = 0;
const indices = m.sources.map(({ commandIndex: i, profile: p }, corner) => {
  const cmd = commands[i];
  const endpoint = p.translation.join() === cmd.from.position.join() ? 0 : 1;
  if (endpoint) assert.deepEqual(p.translation, cmd.to.position);
  const axial = p.local[0] === -1 && p.local[2] === 0;
  const ring = axial ? 0 : (i + endpoint) % commands.length;
  const key = [ring, ...p.local].join();
  const xyz = m.positions[m.indices[corner]];
  if (!ids.has(key)) {
    ids.set(key, positions.length);
    positions.push(axial ? [0, p.local[1], 0] : xyz);
  }
  const id = ids.get(key);
  maxShift = Math.max(maxShift, Math.hypot(...xyz.map((v, k) => v - positions[id][k])));
  return id;
});
// Guard the stated model assumptions. Proximity never selects identities.
assert(maxShift < 1e-12);
const triangles = [];
const kept = [];
for (let i = 0; i < indices.length; i += 3) {
  const f = indices.slice(i, i + 3);
  if (new Set(f).size === 3) {
    triangles.push(f);
    kept.push(i / 3);
  }
}
assert.equal(m.indices.length / 3 - triangles.length, 2 * commands.length);
const shell = orient(positions.map(point), triangles);
const rounded = emit(
  shell.vertices,
  [{ skin: shell.faces, cap: [], volume: shell.volume }],
  shell.volume,
);
assert(rounded.ok, rounded.issue);
assert.equal(inside(point([0, 1, 0]), shell), false);
assert.equal(inside(point([0, 0.08, 0]), shell), true);
console.log('Ring and pole identities', {
  positions: positions.length,
  triangles: triangles.length,
  maxShift,
  volume: number(shell.volume),
  float32RelativeError: rounded.relativeError,
});

const original = expandGeometry(m);
const buffers = {};
for (const [field, width] of Object.entries({
  positions: 4,
  normals: 3,
  weights: 4,
  colors: 4,
  bones: 1,
})) {
  const data = original[field];
  const trimmed = new data.constructor(kept.length * 3 * width);
  for (const [to, from] of kept.entries()) {
    trimmed.set(data.subarray(from * 3 * width, (from + 1) * 3 * width), to * 3 * width);
  }
  buffers[field] = trimmed;
}
// Keep the gallery's teal on the isolated VASE rule.
assert(!original.materials);
buffers.materialIds = new Uint32Array(kept.length);
buffers.materials = [
  resolveMaterial({ glossiness: 0.62, metallicity: 0.08 }, [0.12, 0.65, 0.63, 1]),
];
const here = (file) => new URL(file, import.meta.url);
const vase = { ...shell, original: triangles, buffers };
const cutter = operand(await readFile(here('vase-cutter.mdg'), 'utf8'));
const stats = {};
console.time('intersection');
const result = intersect(vase, cutter, { stats });
console.timeEnd('intersection');
assert.equal(result.parts.length, 1);
assert(result.rounded.ok);
assert(result.rounded.relativeError < 1e-6);
assert(stats.pairTests < stats.allPairs && stats.rayTests < stats.allRayTriangles);
console.log(stats, {
  volume: number(result.volume),
  triangles: result.faces.length,
  loops: result.loops,
  segments: result.seams.length,
  error: result.rounded.relativeError,
});
assert.equal(result.loops, 1);
assert(
  result.seams.every((pair) =>
    pair.every((i) => 128n * result.vertices[i][2] === 15n * result.vertices[i][3]),
  ),
);
const cut = output(result);
const roundtrip = adapt(cut);
assert.equal(roundtrip.vertices.length, result.vertices.length);
assert.deepEqual(
  auditShell(roundtrip.vertices.map(point), roundtrip.faces, false).volume,
  result.rounded.volume,
);
assert.deepEqual(new Set(cut.materialIds), new Set([0, 1]));
const bytes = exportGLB(cut);
const { issues } = await validator.validateBytes(bytes);
assert.equal(issues.numErrors + issues.numWarnings, 0, JSON.stringify(issues.messages.slice(0, 3)));
if (process.argv.includes('--verify')) {
  console.time('exhaustive');
  const reference = intersect(vase, cutter, { indexed: false });
  console.timeEnd('exhaustive');
  for (const field of ['volume', 'vertices', 'faces', 'seams', 'origins', 'discarded']) {
    assert.deepEqual(result[field], reference[field], field);
  }
  assert.deepEqual(exportGLB(output(reference)), bytes);
  console.log('Exact mesh, classifications and GLB match exhaustive traversal');
}
await writeFile(here('vase-cut.glb'), bytes);
console.log('Validated GLB', bytes.length);
