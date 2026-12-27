import assert from 'node:assert/strict';
import { buildIntermediateGeometry } from '../../src/geometry/index.ts';
import { expandGeometry } from '../../src/geometry/intermediate.ts';
import { point } from '../folded-seam/fold.mjs';
import { orient } from './intersect.mjs';

// Explicit opt-in for a static, closed Y-axis lathe with an open meridian
// between two poles. Start at (radius,0,0) in the identity frame. Shared
// command endpoints identify rings, without a position-based weld.
export function closedLathe(input) {
  const { commands } = input;
  assert(
    commands.length >= 3 &&
      commands.every((c) => c.kind === 'segment' && c.profile === commands[0].profile),
  );
  const [radius, y, z] = commands[0].from.position;
  assert(radius > 0 && y === 0 && z === 0);
  const built = buildIntermediateGeometry(input);
  assert(built.ok);
  const m = built.mesh;
  assert(m.bones.every((b) => b === 0));
  const ids = new Map();
  const positions = [];
  let maxShift = 0;
  const indices = m.sources.map(({ commandIndex: i, profile: p }, corner) => {
    const cmd = commands[i];
    const endpoint = p.translation.join() === cmd.from.position.join() ? 0 : 1;
    if (endpoint) assert.deepEqual(p.translation, cmd.to.position);
    const axial = p.local[0] === -radius && p.local[2] === 0;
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
  assert(maxShift < 1e-12, 'lathe closure or pole identity mismatch');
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

  assert(!original.materials);
  return { ...shell, original: triangles, buffers, maxShift };
}
