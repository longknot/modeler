import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { coplanarSeparated } from '../../src/geometry/solids/contacts.ts';
import { corners, meet, triangle } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';
import { interceptContacts, withoutShortcut } from './contact-control.mjs';
const dir = process.argv[2];
assert(dir, 'Pass a capture directory');
const finish = interceptContacts();
const { checkGeneralPair } = await import('../../src/geometry/solids/boundary.ts');
finish();
for (const [file, key] of [
  ['flange', 'FLANGE'],
  ['manifold', 'MANIFOLD'],
  ['shadows', 'SCULPTURE'],
]) {
  const m = deserialize(readFileSync(join(dir, file))).get(key);
  const faces = m.faces.map((t) => triangle(corners(m.vertices, t)));
  const index = new FaceIndex(faces);
  const pairs = [];
  for (const [i, a] of faces.entries())
    for (const j of index.pairs(a, i)) {
      const b = faces[j];
      if (!a.t.some((x) => b.t.includes(x)) && meet(a, b) === null) pairs.push([a, b]);
    }
  console.log(
    file,
    faces.length,
    pairs.length,
    'separated',
    pairs.filter(([a, b]) => coplanarSeparated(a, b)).length,
  );
  // Time the general checker, including the exact coplanarity check.
  const run = () => {
    for (const [a, b] of pairs) checkGeneralPair(a, b);
  };
  const control = [];
  const sat = [];
  for (const use of [false, true, true, false, true, false, false, true]) {
    const start = performance.now();
    if (use) run();
    else withoutShortcut('coplanar', run);
    (use ? sat : control).push(+(performance.now() - start).toFixed(2));
  }
  console.log({ control, sat });
}
