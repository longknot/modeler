// Research only. Compare exact pair predicates on already validated boundaries.
// Expose the private reference checker in this process without changing its code.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { corners, distance, exactPoint, side, triangle } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';

const hook = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    if (!url.endsWith('/solids/boundary.ts')) return result;
    return { ...result, source: `${result.source}\nexport {checkPair};` };
  },
});
const { checkPair } = await import('../../src/geometry/solids/boundary.ts');
hook.deregister();

// In the common plane, a directed edge of a has the triangle to its left.
// Strictly exterior points cannot contribute another point of contact.
function outside(a, p, q, r) {
  const i = a.t.indexOf(p);
  const next = a.t[(i + 1) % 3];
  const prev = a.t[(i + 2) % 3];
  return (
    (side(a.n, p, next, q) < 0n && side(a.n, p, next, r) < 0n) ||
    (side(a.n, prev, p, q) < 0n && side(a.n, prev, p, r) < 0n)
  );
}
function certificate(a, b) {
  const shared = a.t.filter((p) => b.t.includes(p));
  if (shared.length === 2) {
    const [p, q] = shared;
    const r = b.t.find((x) => !a.t.includes(x));
    if (distance(a, r)) return 'edge';
    const s = a.t.find((x) => !b.t.includes(x));
    return side(a.n, p, q, r) * side(a.n, p, q, s) < 0n ? 'flatEdge' : null;
  }
  if (shared.length !== 1) return null;
  const [p] = shared;
  const [q, r] = b.t.filter((x) => x !== p);
  const u = distance(a, q);
  const v = distance(a, r);
  if (u * v > 0n) return 'vertex';
  const [s, t] = a.t.filter((x) => x !== p);
  if (u || v) return distance(b, s) * distance(b, t) > 0n ? 'vertex' : null;
  return outside(a, p, q, r) || outside(b, p, s, t) ? 'flatVertex' : null;
}

// Negative controls share an edge on the same side, overlap in the
// interior, cross away from the common vertex, or duplicate the face.
const origin = exactPoint([0, 0, 0]);
const x = exactPoint([4, 0, 0]);
const y = exactPoint([0, 4, 0]);
const base = triangle([origin, x, y]);
for (const other of [
  triangle([origin, x, exactPoint([1, 1, 0])]),
  triangle([origin, exactPoint([3, 1, 0]), exactPoint([1, 1, 0])]),
  triangle([origin, exactPoint([1, 1, -1]), exactPoint([1, 1, 1])]),
  base,
]) {
  for (const [a, b] of [
    [base, other],
    [other, base],
  ]) {
    assert.equal(certificate(a, b), null);
    if (other !== base) assert.throws(() => checkPair(a, b));
  }
}

// Include valid and invalid incident pairs in several orientations. The
// certificate may decline valid pairs but may never accept an invalid one.
function checkStar() {
  const rim = [];
  for (const z of [-1, 0, 1]) {
    for (const x of [-1, 0, 1]) {
      for (const y of [-1, 0, 1]) {
        if ((x || y || z) && (!z || !y)) rim.push(exactPoint([x, y, z]));
      }
    }
  }
  const faces = [];
  for (const [i, p] of rim.entries())
    for (const q of rim.slice(0, i)) {
      if (p.slice(0, 3).every((v, k) => v === -q[k])) continue;
      faces.push(triangle([origin, p, q]));
    }
  let certified = 0;
  let invalid = 0;
  for (const a of faces)
    for (const b of faces) {
      if (a === b) continue;
      if (certificate(a, b)) {
        checkPair(a, b);
        certified++;
      } else {
        try {
          checkPair(a, b);
        } catch (error) {
          assert.match(
            error.message,
            /Surface self-intersection|Coplanar overlap|Crossing coplanar faces/,
          );
          invalid++;
        }
      }
    }
  assert(certified && invalid);
  console.log('star', { pairs: faces.length * (faces.length - 1), certified, invalid });
}
checkStar();

function inspect(solid) {
  const faces = solid.faces.map((face) => triangle(corners(solid.vertices, face)));
  const index = new FaceIndex(faces);
  const pairs = faces.map((face, i) => index.pairs(face, i));
  const counts = {};
  function scan(mode) {
    const start = performance.now();
    for (const [i, ids] of pairs.entries())
      for (const j of ids) {
        const a = faces[i];
        const b = faces[j];
        const reason = mode === 'reference' ? null : certificate(a, b);
        if (mode === 'verify') {
          const key = reason ?? 'fallback';
          counts[key] = (counts[key] ?? 0) + 1;
        }
        if (!reason || mode !== 'fast') checkPair(a, b);
      }
    return Math.round(performance.now() - start);
  }
  scan('verify');
  const times = ['reference', 'fast', 'fast', 'reference'].map(scan);
  return { counts, times };
}
const dir = process.argv[2];
assert(dir, 'Pass a capture directory');
for (const [file, name] of [
  ['flange', 'FLANGE'],
  ['manifold', 'MANIFOLD'],
  ['shadows', 'SCULPTURE'],
]) {
  const solids = deserialize(readFileSync(join(dir, file)));
  console.log(name, inspect(solids.get(name)));
}
