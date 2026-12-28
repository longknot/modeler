import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { interceptContacts, withoutShortcut } from '../solid-acceleration/contact-control.mjs';
import { measure } from '../solid-acceleration/diagonal.mjs';
import { cases, source } from './cases.mjs';
import * as observer from './observe.mjs';

const contacts = process.argv.includes('--compare-contacts');
const coplanar = process.argv.includes('--compare-coplanar');
const parity = process.argv.includes('--compare-parity');
const subdivision = process.argv.includes('--compare-subdivision');
assert([contacts, coplanar, parity, subdivision].filter(Boolean).length <= 1);
const control = parity
  ? await import('../solid-acceleration/parity-control.mjs')
  : subdivision
    ? await import('../solid-acceleration/subdivision-control.mjs')
    : undefined;
const finish = (contacts || coplanar) && interceptContacts();
const buffers = new URL('../../src/geometry/solids/buffers.ts', import.meta.url).href;
let linked = false;
const hooks = registerHooks({
  resolve(id, context, next) {
    if (context.parentURL !== buffers || id !== './diagonals.js') return next(id, context);
    linked = true;
    return next(new URL('./observe.mjs', import.meta.url).href, context);
  },
});
const { prepareSolid, combineSolids, solidBuffers } = await import(
  '../../src/geometry/solids/index.ts'
);
hooks.deregister();
if (finish) finish();
control?.ready();
assert(linked, 'Cannot observe the library diagonal repair');
const { buildIntermediateGeometry } = await import('../../src/geometry/index.ts');
const { stream } = await import('../../test/conformance/geometry/linerule-helpers.ts');

function prepare(shape, pose) {
  const built = buildIntermediateGeometry(stream(source(shape, pose)));
  assert(built.ok, JSON.stringify(built.diagnostics));
  return prepareSolid(built.mesh);
}

// Independent unreduced arithmetic. No floating conversion or library adder.
function sum([n, d], [m, e]) {
  return [n * e + m * d, d * e];
}
function check(x, y, target) {
  if (!x || !y) return null;
  const [n, d] = sum(x, y);
  return n * target[1] === target[0] * d;
}
const ms = (start) => Math.round((performance.now() - start) * 100) / 100;
// Compare each source mesh once. Thousands of output faces can reference
// the same arrays. Retain the operand identity and all corner metadata.
function snapshot(result, sources) {
  if (!result.ok) return result;
  const { vertices, faces, volume, shells } = result.value;
  return {
    vertices,
    faces,
    volume,
    shells,
    sources: result.value.sources.map(({ mesh, ...source }) => {
      const index = sources.indexOf(mesh);
      assert(index >= 0);
      return { ...source, mesh: index };
    }),
  };
}
function run({ id, a, b, pose }, evidence) {
  const start = performance.now();
  const left = prepare(a, '');
  const right = prepare(b, pose);
  const row = { id, pose, prepareMs: ms(start) };
  if (!left.ok || !right.ok) return { ...row, preparation: [left.diagnostics, right.diagnostics] };
  const x = left.value;
  const y = right.value;
  const meshes = evidence && [...new Set([...x.sources, ...y.sources].map((s) => s.mesh))];
  evidence?.push(meshes);
  const results = {};
  const volumes = {};
  for (const [name, op, l, r] of [
    ['intersection', 'intersect', x, y],
    ['union', 'union', x, y],
    ['ab', 'difference', x, y],
    ['ba', 'difference', y, x],
  ]) {
    const t = performance.now();
    const exact = combineSolids(op, l, r);
    const result = { buildMs: ms(t) };
    results[name] = result;
    evidence?.push(snapshot(exact, meshes));
    if (!exact.ok) {
      result.construction = exact.diagnostics[0];
      continue;
    }
    result.faces = exact.value.faces.length;
    const v = performance.now();
    volumes[name] = exact.value.volume;
    result.volumeMs = ms(v);
    const { calls, proposals } = observer;
    const s = performance.now();
    const out = solidBuffers(exact.value);
    result.bufferMs = ms(s);
    evidence?.push(out);
    assert(observer.calls - calls <= 1);
    result.retry =
      observer.calls === calls ? 'none' : observer.proposals === proposals ? 'no-swap' : 'swapped';
    if (out.ok) result.emitted = out.value.positions.length / 12;
    else result.conversion = out.diagnostics[0];
  }
  const { intersection: i, union: u, ab, ba } = volumes;
  const identities = {
    union: check(u, i, sum(x.volume, y.volume)),
    ab: check(ab, i, x.volume),
    ba: check(ba, i, y.volume),
  };
  return { ...row, results, identities };
}
assert.equal(new Set(cases.map((c) => c.id)).size, 100);
const compare = control || coplanar || contacts || process.argv.includes('--compare');
const filter = process.argv.slice(2).find((arg) => !arg.startsWith('--compare'));
const selected = cases.filter((c) => !filter || c.id === filter || c.id.startsWith(`${filter}/`));
assert(selected.length, 'Expected a pair or a pair/placement ID');
for (const c of selected) {
  const evidence = compare ? [] : undefined;
  const row = run(c, evidence);
  if (compare) {
    // Compare values directly, including BigInts, source provenance and
    // typed arrays. V8 serialization can vary with internal array storage.
    const reference = [];
    const replay = () => run(c, reference);
    const baseline = control
      ? control.previous(replay)
      : contacts || coplanar
        ? withoutShortcut(contacts ? 'general' : 'coplanar', replay)
        : measure('boxes', replay);
    assert.deepEqual(row.preparation, baseline.preparation);
    assert.deepEqual(row.identities, baseline.identities);
    assert.deepEqual(evidence, reference, c.id);
  }
  console.log(JSON.stringify(row));
  if (row.preparation || Object.values(row.identities).includes(false)) process.exitCode = 1;
}
