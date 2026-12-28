import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { checkGeneralPair, checkPair } from '../../src/geometry/solids/boundary.ts';
import { planeSigns, sharedContact } from '../../src/geometry/solids/contacts.ts';
import { corners, distance, exactPoint, triangle } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';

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
    assert.equal(sharedContact(a, b), false);
    if (other !== base) assert.throws(() => checkPair(a, b));
  }
}

// Include valid and invalid incident pairs in several orientations. The
// certificate may decline valid pairs but may never accept an invalid one.
function checkStar() {
  const straddles = (f, g) => {
    const u = distance(f, g.t[1]);
    const v = distance(f, g.t[2]);
    return (u || v) && u * v <= 0n;
  };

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
  let opposite = 0;
  let invalid = 0;
  for (const a of faces)
    for (const b of faces) {
      if (a === b) continue;
      if (sharedContact(a, b)) {
        checkGeneralPair(a, b);
        certified++;
        if (!a.t.slice(1).some((p) => b.t.includes(p)) && straddles(a, b) && straddles(b, a))
          opposite++;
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
  assert.equal(certified - opposite, 3840);
  assert.equal(opposite, 1980);
  assert.equal(invalid, 1068);
  console.log('star', { pairs: faces.length * (faces.length - 1), certified, opposite, invalid });
}
checkStar();

function inspect(solid) {
  const faces = solid.faces.map((face) => triangle(corners(solid.vertices, face)));
  const index = new FaceIndex(faces);
  const pairs = faces.map((face, i) => index.pairs(face, i));
  const counts = {};
  function scan(mode) {
    const classify = planeSigns();
    const start = performance.now();
    for (const [i, ids] of pairs.entries())
      for (const j of ids) {
        const a = faces[i];
        const b = faces[j];
        if (mode === 'verify') {
          let key = 'fallback';
          if (sharedContact(a, b)) {
            const edge = a.t.filter((p) => b.t.includes(p)).length === 2;
            const flat = b.t.every((p) => !distance(a, p));
            key = flat ? (edge ? 'flatEdge' : 'flatVertex') : edge ? 'edge' : 'vertex';
          }
          counts[key] = (counts[key] ?? 0) + 1;
        }
        if (mode === 'fast') checkPair(a, b, classify);
        else checkGeneralPair(a, b);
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
