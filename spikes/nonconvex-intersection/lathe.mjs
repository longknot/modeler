// Optional, model-specific topology experiment. The supplied MDG stays untouched.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { stream } from '../../test/conformance/geometry/linerule-helpers.ts';
import { point } from '../folded-seam/fold.mjs';
import { emit, number } from '../tetra-section/section.mjs';
import { inside, orient } from './intersect.mjs';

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
for (let i = 0; i < indices.length; i += 3) {
  const f = indices.slice(i, i + 3);
  if (new Set(f).size === 3) triangles.push(f);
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
