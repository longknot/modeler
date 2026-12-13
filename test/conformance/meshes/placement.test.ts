import { expect, it } from 'vitest';
import { createModeler } from '../../../src/api/index.js';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import {
  parseCommandStream,
  serializeCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { type MeshResources, parseMesh } from '../../../src/meshes/index.js';
import { fakeBackend } from '../api/helpers.js';
const source = (body: string, rules = '') => `startshape S\nrule S {${body}}\n${rules}`;
function lowered(text: string) {
  const p = parse(text);
  if (!p.ok) throw Error(JSON.stringify(p.diagnostics));
  const l = lowerProgram(p.ast, text);
  if (!l.ok) throw Error(JSON.stringify(l.diagnostics));
  return l.document;
}
function stream(body: string, rules = '') {
  const r = evaluate(lowered(source(body, rules)).scene, {
    t: 0,
    seed: 1,
    rng: createMulberry32(),
  });
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.stream;
}
function imported() {
  const r = parseMesh(
    new TextEncoder().encode('v 0 0 0\nv 1 0 0\nv 0 1 0\nvt 0 0\nvt 1 0\nvt 0 1\nf 1/1 2/2 3/3'),
    'obj',
  );
  if (!r.ok) throw Error('fixture');
  return r.mesh;
}
it('[MSH-R004] parses and serializes named mesh frames without resource bytes', () => {
  const s = stream('MESH("Panel") {x 2 s 2}');
  expect(s.commands[0]).toMatchObject({
    kind: 'mesh',
    name: 'Panel',
    frame: { position: [2, 0, 0], scale: 2 },
  });
  expect(parseCommandStream(serializeCommandStream(s))).toMatchObject({ ok: true });
  for (const body of ['MESH()', 'MESH(3)', 'MESH("")']) expect(parse(source(body)).ok).toBe(false);
  expect(parse('startshape MESH\nrule MESH {}').ok).toBe(false);
  const doc = lowered(source('MESH("Panel")'));
  const invalid = structuredClone(doc);
  const command = invalid.scene.rules[0]?.body.items[0];
  if (command && command.kind === 'command') Object.assign(command, { mesh: undefined });
  expect(validateDocument(invalid).ok).toBe(false);
});
it('[MSH-R004] rejects mesh use in profiles and missing resource references', () => {
  const r = evaluate(lowered(source('MOVETO {} LINETO(P) {z 1}', 'rule P {MESH("Panel")}')).scene, {
    t: 0,
    seed: 1,
    rng: createMulberry32(),
  });
  expect(r).toMatchObject({ ok: false, diagnostics: [{ code: 'MSH-E004' }] });
  expect(buildGeometry(stream('MESH("Missing")'))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MSH-E003' }],
  });
});
it('[MSH-R005] applies transforms, reflected winding, UV offsets and material inheritance', () => {
  const meshes = { Panel: imported() };
  const built = buildGeometry(
    stream('MATERIAL {basecolor .2 .3 .4 texture "Image"} MESH("Panel") {x 2 s -2 u .25 v .5}'),
    { meshes },
  );
  if (!built.ok) throw Error(JSON.stringify(built.diagnostics));
  const g = built.buffers;
  expect([...g.positions]).toEqual([2, 0, 0, 1, 2, -2, 0, 1, 0, 0, 0, 1]);
  expect(g.normals[2]).toBe(-1);
  expect([...g.weights.slice(0, 2)]).toEqual([0.25, 0.5]);
  expect(g.materials?.[0]?.texture).toBe('Image');
  const noUV = { positions: meshes.Panel.positions, normals: meshes.Panel.normals };
  expect(
    buildGeometry(stream('MATERIAL {texture "Image"} MESH("Panel")'), { meshes: { Panel: noUV } }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'MSH-E004' }] });
  expect(buildGeometry(stream('MESH("Panel") {s 0}'), { meshes })).toMatchObject({
    ok: true,
    buffers: { positions: new Float32Array() },
  });
  expect(buildGeometry(stream('VERTEX {} MESH("Panel")'), { meshes })).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'GEO-E001' }],
  });
});
it('[MSH-R002] [MSH-R006] snapshots compile resources, reuses static mesh geometry and exports posed STL', () => {
  const backend = fakeBackend();
  const data = imported();
  const meshes: Record<string, typeof data> = { Panel: data };
  const view = createModeler({ backend, meshes });
  expect(view.compile(`duration 2\n${source('R .8 MESH("Panel") {x 2}')}`)).toMatchObject({
    ok: true,
  });
  const stl = view.exportSTL();
  const decodedExport = parseMesh(stl, 'stl');
  expect(decodedExport.ok).toBe(true);
  if (decodedExport.ok) {
    expect(decodedExport.mesh.positions.length).toBe(9);
    expect(decodedExport.mesh.positions[0]).toBe(2);
    expect([...decodedExport.mesh.normals]).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  }
  const uploaded = backend.state.uploads[0];
  data.positions.fill(99);
  Reflect.deleteProperty(meshes, 'Panel');
  view.seek(1);
  expect(view.exportSTL()).toEqual(stl);
  expect(backend.state.uploads.at(-1)).toBe(uploaded);
  expect(uploaded?.positions[0]).toBe(2);
  expect(view.compile(source('MESH("Panel")'))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MSH-E003' }],
  });
  view.dispose();
  const broken = createModeler({
    backend: fakeBackend(),
    meshes: {
      A: { positions: new Float32Array(2), normals: new Float32Array(2) },
    } as MeshResources,
  });
  expect(broken.compile(source('MESH("A")'))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MSH-E002' }],
  });
  broken.dispose();
});

it('[MSH-R004] rejects mesh commands in camera and parameter-track evaluation', () => {
  for (const text of [
    'startshape S\ncamerarule C\nrule S {}\nrule C {FRAME {} MESH("Panel")}',
    'startshape S\nrule S : MOVE {VERTEX {}}\nrule MOVE {FRAME {} MESH("Panel") FRAME {x 1}}',
  ]) {
    const r = evaluate(lowered(text).scene, { t: 0, seed: 1, rng: createMulberry32() });
    expect(r).toMatchObject({ ok: false, diagnostics: [{ code: 'MSH-E004' }] });
  }
});

it('[MSH-R005] preserves explicit bone ownership and rejects expanded mesh budgets', () => {
  const mesh = imported();
  const s = stream('MESH("Panel")');
  const command = s.commands[0];
  if (command?.kind !== 'mesh') throw Error('fixture');
  Object.assign(command.frame, { bone: 7 });
  const g = buildGeometry(s, { meshes: { Panel: mesh } });
  if (!g.ok) throw Error('geometry');
  expect([...g.buffers.bones]).toEqual([7, 7, 7]);
  const count = 100000;
  const positions = new Float32Array(count * 9);
  const normals = new Float32Array(count * 9);
  for (let i = 0; i < count; i++) {
    positions.set(mesh.positions, i * 9);
    normals.set(mesh.normals, i * 9);
  }
  expect(
    buildGeometry(stream('MESH("Big") MESH("Big") MESH("Panel")'), {
      meshes: { Big: { positions, normals }, Panel: mesh },
    }),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'MSH-E002' }] });
}, 20000);
it('[MSH-R006] samples DSL mesh placement animation deterministically without retained plans', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend, meshes: { Panel: imported() } });
  expect(
    view.compile(
      'duration 1\nstartshape S\nrule S : MOVE dynamic {R .8 MESH("Panel")}\nrule MOVE fps 1 {FRAME {} FRAME {x 2}}',
    ).ok,
  ).toBe(true);
  const original = view.exportSTL();
  view.seek(0.5);
  expect(backend.state.uploads.at(-1)?.positions[0]).toBeCloseTo(1);
  const middle = view.exportSTL();
  expect(middle).not.toEqual(original);
  view.seek(0);
  expect(view.exportSTL()).toEqual(original);
  view.seek(0.5);
  expect(view.exportSTL()).toEqual(middle);
  view.dispose();
});
