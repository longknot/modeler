import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { deserialize } from 'node:v8';
import { corners, triangle } from '../../src/geometry/solids/exact.ts';
import { FaceIndex } from '../../src/geometry/solids/spatial.ts';
import { planeSigns, signControl } from './contact-control.mjs';

const dir = process.argv[2];
assert(dir, 'Pass a local capture directory');
const control = await signControl();
const { checkPair } = await import('../../src/geometry/solids/boundary.ts');
control.ready();
for (const [file, name] of [
  ['flange', 'FLANGE'],
  ['manifold', 'MANIFOLD'],
  ['shadows', 'SCULPTURE'],
]) {
  const mesh = deserialize(readFileSync(join(dir, file))).get(name);
  const faces = mesh.faces.map((t) => triangle(corners(mesh.vertices, t)));
  const index = new FaceIndex(faces);
  const pairs = [];
  for (const [i, a] of faces.entries())
    for (const j of index.pairs(a, i)) {
      const b = faces[j];
      if (a.t.some((p) => b.t.includes(p))) pairs.push([a, b]);
    }
  // Compare the same ordered incident pairs. Start each scan with an empty cache.
  const scan = (classify) => {
    for (const [a, b] of pairs) checkPair(a, b, classify);
  };
  const modes = {
    previous: () => control.previous(() => scan()),
    uncached: () => scan(),
    cached: () => scan(planeSigns()),
  };
  const order = Object.keys(modes);
  for (const run of Object.values(modes)) run();
  for (const mode of [...order, ...order.toReversed()]) {
    const start = performance.now();
    modes[mode]();
    console.log(name, pairs.length, mode, (performance.now() - start).toFixed(2));
  }
}
