import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compileGeometry, createModeler, exportGLB } from '../../../src/index.js';
import {
  parseCommandStream,
  parseDocument,
  serializeCommandStream,
  serializeDocument,
  validateCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';
import { stream, geometry } from './linerule-helpers.js';

const parts = `rule A { MATERIAL {basecolor 1 0 0} MOVETO {z -1} LINETO(P) {z 2} }
rule B { MATERIAL {basecolor 0 0 1} MOVETO {x 1 z -1} LINETO(P) {z 2} }
rule P { VERTEX {x -1 y -1} VERTEX {x -1 y 1} VERTEX {x 1 y 1} VERTEX {x 1 y -1} CLOSE CAP }`;
const scene = `startshape CUT
rule CUT = difference(BASE,solid(B))
rule BASE = solid(A)
${parts}`;

it('[LANG-R046] binds solid sources, calls and aliases', () => {
  expect(parseOk('rule S = solid(A)').statements[0]).toMatchObject({
    kind: 'solidExpression',
    solid: 'A',
    solidSpan: { start: 15, end: 16 },
  });
  expect(parseOk('rule solid { BALL {} }').statements[0]).toMatchObject({ name: 'solid' });
  expect(parse('rule S = solid()').ok).toBe(false);
  const doc = lowerOk(
    `import "kit" as K
startshape TOP
rule TOP = union(K.CUT,intersect(solid(K.A),ALIAS))
rule ALIAS = K.BASE`,
    { resolver: { resolve: () => scene } },
  ).document;
  expect(doc.scene.solidOperations?.map((o) => o.name)).toContain('K.CUT');
  for (const bad of [
    'rule T = union(solid(A),profile(P))',
    'rule T = xor(BASE,BASE)',
    'rule T = union(BASE,BASE,BASE)',
    'rule T = solid(C)\nrule C = T',
    'rule T = solid(UNKNOWN)',
    'rule T = profile(BASE)',
    'rule T * BASE {}',
    'rule T {LINETO(BASE) {z 1}}',
    'rule T = union(BASE,A)',
    'rule T = solid(PF)\nrule PF = profile(P)',
  ]) {
    expect(lowerFail(`${scene}\n${bad}`).code, bad).toBe('LANG-E016');
  }
});
it('[IR-R047] round trips solid documents and streams', () => {
  const doc = lowerOk(scene).document;
  expect(parseDocument(serializeDocument(doc)).value).toEqual(doc);
  expect(
    validateDocument({
      ...doc,
      scene: { ...doc.scene, settings: { ...doc.scene.settings, linerule: 'BASE' } },
    }).ok,
  ).toBe(false);
  const s = stream(scene);
  expect(parseCommandStream(serializeCommandStream(s)).value).toEqual(s);
  expect(
    validateDocument({
      ...doc,
      scene: { ...doc.scene, solidOperations: doc.scene.solidOperations?.slice().reverse() },
    }).ok,
  ).toBe(false);
  expect(validateCommandStream({ ...s, solidSources: [] }).ok).toBe(false);
  expect(validateCommandStream({ ...s, solidSources: [{ name: 'A', stream: s }] }).ok).toBe(false);
  for (const rule of [
    'rule BAD dynamic {BALL {}}',
    'rule BAD { BAD {} }',
    'rule BAD { CUT {} }',
    'rule BAD {BALL {}}\nrule BAD { BALL {} }',
  ]) {
    expect(lowerFail(`${scene}\nrule X = solid(BAD)\n${rule}`).code, rule).toBe('IR-E002');
  }
});
it('[EVAL-R032] isolates demanded sources and repeats placements', () => {
  const input = `${scene.replace('startshape CUT', 'startshape MAIN')}
rule MAIN { CUT {} CUT {x 4} BALL {s .1} }
rule UNUSED = solid(OPEN)
rule OPEN { VERTEX {} }`;
  for (const prefix of ['', 'evalmode bfs\n']) {
    const s = stream(prefix + input);
    expect(s.commands.map((c) => c.kind)).toEqual(['solid', 'solid', 'ball']);
    expect(s.solidSources?.map((c) => c.name).sort()).toEqual(['A', 'B']);
    expect(compileGeometry(prefix + input).ok).toBe(true);
  }
});
it('[GEO-R114] draws exact chains and preserves materials', () => {
  const g = geometry(scene);
  expect(g.materials?.map((m) => m.baseColor)).toEqual([
    [1, 0, 0],
    [0, 0, 1],
  ]);
  expect(g.positions.length).toBeGreaterThan(0);
  expect(exportGLB(g).length).toBeGreaterThan(100);
  const gap = scene
    .replace('difference(BASE,solid(B))', 'union(BASE,solid(B))')
    .replace('x 1 z -1', 'x 2.00000001 z -1');
  expect(compileGeometry(gap).diagnostics[0]?.code).toBe('GEO-E011');
  const final = `${gap.replace('startshape CUT', 'startshape FINAL')}\nrule FINAL = difference(CUT,solid(B))`;
  expect(geometry(final).positions.length).toBe(144);
  expect(
    geometry(scene.replace('difference(BASE,solid(B))', 'difference(BASE,BASE)')).positions.length,
  ).toBe(0);
  expect(compileGeometry(scene.replace('CLOSE CAP', 'CLOSE')).diagnostics[0]?.code).toBe(
    'GEO-E010',
  );
});
it('[GEO-R114] places and mirrors results before checked output', () => {
  const placed = `${scene.replace('startshape CUT', 'startshape MAIN')}\nrule MAIN { CUT {x 5 s -2} }`;
  const g = geometry(placed);
  const x = g.positions.filter((_, i) => i % 4 === 0);
  expect([Math.min(...x), Math.max(...x)]).toEqual([5, 7]);
  for (let i = 0; i < g.positions.length; i += 4) {
    const n = g.normals[(i / 4) * 3];
    if (n === 1) expect(g.positions[i]).toBe(7);
    if (n === -1) expect(g.positions[i]).toBe(5);
  }
  expect(compileGeometry(placed.replace('x 5', 'x 1000000000')).diagnostics[0]?.code).toBe(
    'GEO-E011',
  );
});

it('[GEO-R114] compiles static modules and rebinds ordinary numeric parameters', () => {
  const text = 'import "kit" as Part\nstartshape DISPLAY\nrule DISPLAY { Part.CUT {rz 90} }';
  const moduleSource = `param float Offset = 1 [.1,1.8]
${scene.replace('x 1 z -1', 'x $Offset z -1')}`;
  const resolver = { resolve: () => moduleSource };
  const get = (offset: number) => {
    const r = compileGeometry(text, { resolver, params: { 'Part.Offset': offset } });
    if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
    return r.geometry.positions;
  };
  expect(get(0.5)).not.toEqual(get(1));
  const view = createModeler({
    backend: {
      ...fakeBackend(),
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'custom',
        mode: 'raster',
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      }),
    },
  });
  try {
    expect(view.compile(scene).ok).toBe(true);
    expect(view.getGeometry()?.positions).toEqual(geometry(scene).positions);
  } finally {
    view.dispose();
  }
});
it('[GEO-R114] accepts empty sources and zero scale', () => {
  expect(geometry('startshape OUT\nrule OUT = solid(EMPTY)\nrule EMPTY {}').positions).toHaveLength(
    0,
  );
  expect(
    geometry(`${scene.replace('startshape CUT', 'startshape OUT')}
rule OUT { CUT {s 0} }`).positions,
  ).toHaveLength(0);
});
for (const name of ['flange', 'manifold', 'shadows']) {
  it(`[EVAL-R032] resolves solid fixture ${name} into a single draw`, () => {
    const source = readFileSync(
      new URL(`../../fixtures/models/solid-${name}.mdg`, import.meta.url),
      'utf8',
    );
    const s = stream(source);
    expect(s.commands.map((c) => c.kind)).toEqual(['solid']);
    expect(validateCommandStream(s).ok).toBe(true);
  });
}

it('[EVAL-R032] places the bore and six drills through the entire flange', () => {
  const src = readFileSync(
    new URL('../../fixtures/models/solid-flange.mdg', import.meta.url),
    'utf8',
  );
  const tools = stream(src).solidSources?.find((s) => s.name === 'TOOLS')?.stream.commands;
  expect(tools).toHaveLength(7);
  for (const tool of tools ?? []) {
    if (tool.kind !== 'segment') throw new Error('Expected a drill path');
    expect(tool.from.position[2]).toBeLessThan(-0.22);
    expect(tool.to.position[2]).toBeGreaterThan(0.22);
  }
});
