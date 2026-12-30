import Module from 'manifold-3d';
import { expect, it, vi } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import * as surfaces from '../../../src/api/surface.js';
import { evaluate } from '../../../src/evaluator/index.js';
import {
  compileGeometry,
  compileGeometryAsync,
  createModeler,
  parseMesh,
} from '../../../src/index.js';
import { parseDocument, serializeDocument, validateDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { lowerOk, parseOk } from '../params/helpers.js';

const tile = 'rule TILE { VERTEX {x -1 z -1} VERTEX {z 1} VERTEX {x 1 z -1} }';
const down = 'project(LAND, 0, -2, 0)';
const simple = `startshape DROP
rule DROP * P : ${down} { ANCHOR["base"] {} }
rule LAND { TILE {y 1} }
rule P { FRAME {y 4} }
${tile}`;
function positions(source: string, options?: Parameters<typeof compileGeometry>[1]) {
  const r = compileGeometry(source, options);
  expect(r.diagnostics).toEqual([]);
  if (!r.ok) throw Error('Compilation failed');
  return r.anchors.map((a) => a.position);
}
function fails(source: string, code: string) {
  expect(compileGeometry(source)).toMatchObject({
    ok: false,
    anchors: null,
    geometry: null,
    diagnostics: [{ code }],
  });
}

it('[LANG-R048] parses terminal forms and diagnoses invalid headers', () => {
  const parsed = parseOk('rule A * B : project(T,0,-1,0) {}').statements[0];
  expect(parsed?.kind === 'rule' && parsed.iterators).toEqual([
    {
      name: 'B',
      mode: 'iterate',
      projection: { target: 'T', direction: [0, -1, 0] },
      span: { start: 7, end: 30, line: 1, column: 8 },
    },
  ]);
  expect(parse('rule A * B\n: project(T,0,0,0) {}').diagnostics[0]).toMatchObject({
    code: 'LANG-E013',
    span: { line: 2, column: 18 },
  });
  for (const clause of [
    '* P : project(LAND)',
    '* resample(P,3) : project(Kit.X, +1, -.5, 0)',
    '* ~rotation(P) : connect(G) : project(X)',
    '* project',
    ': project',
  ]) {
    expect(parse(`rule DROP ${clause} {}\nrule project {}`).diagnostics, clause).toEqual([]);
  }
  for (const clause of [
    ': project(T)',
    '* P : project()',
    '* P : project(T,1,2)',
    '* P : project(T,1,2,3,4)',
    '* P : project(T,1,$N,3)',
    '* P : project(T) : A',
    '* P : project(T) : project(U)',
    '* P * Q : project(T)',
    ': P : project(T)',
  ]) {
    expect(parse(`rule DROP ${clause} {}`).diagnostics[0]?.code, clause).toBe('LANG-E014');
  }
  fails(simple.replace(down, 'project(LAND, 0,-0,0)'), 'LANG-E013');
});

it('[IR-R050] qualifies targets and validates v1 round trips', () => {
  const text = 'import "a" as K\nstartshape K.DROP';
  const options = { resolver: { resolve: () => simple } };
  const { document } = lowerOk(text, options);
  const rule = document.scene.rules.find((r) => r.name === 'K.DROP');
  const iterator = rule?.iterators[0];
  expect(iterator).toMatchObject({
    name: 'K.P',
    projection: { target: 'K.LAND', direction: [0, -2, 0] },
  });
  expect(parseDocument(serializeDocument(document))).toEqual({
    ok: true,
    value: document,
    diagnostics: [],
  });
  expect(positions(text, options)).toEqual([[0, 1, 0]]);
  const invalid = (iterators: unknown[], code = 'IR-E002') => {
    expect(
      validateDocument({
        ...document,
        scene: { ...document.scene, rules: [{ ...rule, iterators }] },
      }),
    ).toMatchObject({ ok: false, diagnostics: [{ code }] });
  };
  for (const projection of [
    null,
    { target: '' },
    { target: 'T', direction: [0, 0, 0] },
    { target: 'T', direction: [1, 2] },
  ])
    invalid([{ ...iterator, projection }]);
  invalid([{ ...iterator, projection: { target: 'T', direction: [1, 0, Number.NaN] } }], 'IR-E003');
  invalid([{ ...iterator, mode: 'attach' }]);
  invalid([iterator, iterator]);
});

it('[EVAL-R035] isolates targets and counts index builds through seek and recompilation', () => {
  const source = `startshape WORLD
rule WORLD dynamic { DROP {} DROP {} NEAR {} }
rule NEAR * P : project(LAND) { ANCHOR["near"] {} }
rule UNUSED * P : project(UNDEFINED) {}
${simple.replace('startshape DROP', '').replace('TILE {y 1}', 'TILE["hidden"] {y 1}').replace('ANCHOR["base"] {}', 'TILE["base"] {}')}`;
  const spy = vi.spyOn(surfaces, 'createSurfaceIndex');
  const view = createModeler({ backend: fakeBackend() });
  try {
    expect(view.compile(source).diagnostics).toEqual([]);
    expect(view.getGeometry().positions.length).toBe(24);
    for (const t of [2, 0.5, 0]) {
      view.seek(t);
      expect(view.getAnchors().map((a) => a.position[1])).toEqual([1, 1, 1]);
    }
    expect(spy).toHaveBeenCalledTimes(1);
    expect(view.compile(source.replace('y 1', 'y 2')).diagnostics).toEqual([]);
    expect(view.getAnchors().map((a) => a.position[1])).toEqual([2, 2, 2]);
    expect(spy).toHaveBeenCalledTimes(2);
  } finally {
    spy.mockRestore();
    view.dispose();
  }
});

it('[EVAL-R035] sampling a target resets neither the caller RNG nor its selectors', () => {
  const input = `startshape MAIN
rule MAIN { PICK {} DROP {} PICK {} PICK {} }
rule PICK 1 { ANCHOR["left"] {} }
rule PICK 1 { ANCHOR["right"] {} }
${simple.replace('startshape DROP', '').replace('TILE {y 1}', 'PICK {} PICK {} PICK {} TILE {y 1}').replace('ANCHOR["base"] {}', '')}`;
  const result = compileGeometry(input);
  expect(result.diagnostics).toEqual([]);
  expect(result.anchors).toHaveLength(3);
  expect(result.anchors).toEqual(compileGeometry(input.replace(`: ${down}`, '')).anchors);
});

it('[EVAL-R036] [EVAL-R038] rays hit stacked and zero-distance faces, skip gaps and continue', () => {
  expect(
    positions(`startshape WORLD
rule WORLD { DROP {} LIFT {} }
rule LAND { PAIR {} PAIR {y 2} }
rule PAIR { TILE {x -1} TILE {x 1} }
rule DROP * SKY
  : project(LAND, 0, -1, 0) { ANCHOR["base"] {} }
rule SKY { KEY {x -1 y 4} KEY {y 4} KEY {x 1 y 1} KEY {x 1 y 2} }
rule LIFT * BELOW : project(LAND, 0, 2, 0) { ANCHOR["up"] {} }
rule BELOW { FRAME {x -1 y 1} }
rule KEY { FRAME {} }
${tile}`),
  ).toEqual([
    [-1, 2, 0],
    [1, 0, 0],
    [1, 2, 0],
    [-1, 2, 0],
  ]);
});

it('[EVAL-R036] [EVAL-R040] world ray hits a rotated imported mesh from a transformed parent', () => {
  const panel = parseMesh(new TextEncoder().encode('v -3 -3 0\nv 3 -3 0\nv 0 3 0\nf 1 2 3'), 'obj');
  if (!panel.ok) throw Error('fixture');
  const p = positions(
    `startshape WORLD
rule WORLD { PLACE {x 4 ry 90} }
rule WALL { MESH("Panel") {x 2 ry 90} }
rule PLACE * P : project(WALL, -3, 1, 0) { ANCHOR["hit"] {} }
rule P { FRAME {z 1 rx 90} }`,
    { meshes: { Panel: panel.mesh } },
  );
  expect(p).toEqual([[expect.closeTo(2, 5), expect.closeTo(1, 5), expect.closeTo(0, 5)]]);
});

it('[EVAL-R037] nearest points on a finite face and inside a sphere, with empty misses', () => {
  const source = simple.replace(down, 'project(LAND)').replace('y 4', 'x 0');
  expect(positions(source.replace('TILE {y 1}', 'TILE {x 3 z 1}'))).toEqual([[2, 0, 0]]);
  const [p] = positions(source.replace('TILE {y 1}', 'BALL {}'));
  expect(Math.hypot(...(p ?? []))).toBeGreaterThan(0.9);
  expect(Math.hypot(...(p ?? []))).toBeLessThan(1);
  expect(positions(source.replace('TILE {y 1}', ''))).toEqual([]);
});

it('[EVAL-R038] preserves pose, weights, color and local offsets before the body', () => {
  const source = simple
    .replace('y 4', 'y 4 rz 23 ry 75 s 2 R .8 G .2 B .4 u .6 v .9')
    .replace('y 1', 'rx 25')
    .replace('ANCHOR["base"] {}', 'TILE["base"] {x 1}');
  const a = compileGeometry(source);
  const b = compileGeometry(source.replace(`: ${down}`, '').replace('y 4', 'y 0'));
  expect(a.diagnostics).toEqual([]);
  expect(a.geometry?.positions.length).toBe(12);
  expect(a.geometry).toEqual(b.geometry);
  expect(a.anchors).toEqual(b.anchors);
});

it('[EVAL-R039] rejects invalid dependencies and retained parents', () => {
  fails(simple.replace(down, 'project(MISSING)'), 'EVAL-E001');
  fails(simple.replace('y 4', 'y 1e40'), 'API-E004');
  const recursive = lowerOk(simple.replace('TILE {y 1}', 'LAND {}')).document.scene;
  expect(
    evaluate(recursive, { seed: 7, t: 2, rng: createMulberry32(), limits: { depth: 4 } }),
  ).toMatchObject({
    ok: false,
    stream: null,
    diagnostics: [{ code: 'EVAL-E003', rule: 'LAND' }],
  });
  fails(simple.replace('TILE {y 1}', 'DROP {}').replace('FRAME {y 4}', ''), 'EVAL-E013');
  fails(simple.replace('startshape DROP', 'startshape MAIN\nrule MAIN * DROP {}'), 'EVAL-E013');
  for (const role of ['linerule', 'lightrule']) {
    fails(simple.replace('startshape DROP', `startshape TILE\n${role} DROP`), 'EVAL-E013');
  }
  fails(simple.replace('TILE {y 1}', 'MESH("missing") {}'), 'MSH-E003');
  const moving = simple.replace(
    'startshape DROP',
    `startshape MAIN
rule MAIN : PATH { DROP {} }
rule PATH { FRAME {} FRAME {x .25} }`,
  );
  fails(moving, 'ANIM-E005');
  expect(positions(moving.replace('MAIN : PATH {', 'MAIN : PATH dynamic {'))).toEqual([[0, 1, 0]]);
});

it('[EVAL-R040] projects onto displaced CPU geometry and reports missing maps', () => {
  const source = simple.replace(
    'TILE {y 1}',
    'MATERIAL { displacement "H" midpoint 0 amplitude 2 subdivision 1 } TILE {}',
  );
  const heightMaps = { H: { width: 2, height: 2, data: new Float32Array(4).fill(0.75) } };
  expect(positions(source, { heightMaps })).toEqual([[0, 1.5, 0]]);
  expect(compileGeometry(source, { heightMaps: {} })).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'GEO-E012' }],
  });
});

it('[EVAL-R040] [API-R078] solid targets obey cold and warm kernel semantics without re-resolving imports', async () => {
  const source = `startshape DROP
rule DROP * P : project(CUT,0,0,-1) { ANCHOR["hit"] {} }
rule P { FRAME {x -.5 z 3} }
rule CUT = difference(solid(A),solid(B))
rule A { MOVETO {z -1} LINETO(Q) {z 2} }
rule B { MOVETO {x 1 z -1} LINETO(Q) {z 2} }
rule Q { VERTEX {x -1 y -1} VERTEX {x -1 y 1} VERTEX {x 1 y 1} VERTEX {x 1 y -1} CLOSE CAP }`;
  expect(positions(source)).toEqual([[-0.5, 0, 1]]);
  const loadManifold = vi.fn(() => Module());
  const resolve = vi.fn(() => source);
  const options = { solidKernel: 'manifold', loadManifold, resolver: { resolve } } as const;
  expect(compileGeometry(source, options)).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'API-E008' }],
  });
  expect(loadManifold).not.toHaveBeenCalled();
  const names = ['K.CUT'];
  const pending = compileGeometryAsync('import "kit" as K\nstartshape K.DROP', {
    ...options,
    captureProjectionTargets: names,
  });
  names.length = 0;
  const result = await pending;
  expect(result.ok && result.projectionTargets?.get('K.CUT')?.positions.length).toBeGreaterThan(0);
  expect(result.diagnostics).toEqual([]);
  expect(result.anchors?.[0]?.position).toEqual([-0.5, 0, 1]);
  expect(resolve).toHaveBeenCalledTimes(1);
  expect(loadManifold).toHaveBeenCalledTimes(1);
  expect(positions(source, options)).toEqual([[-0.5, 0, 1]]);
});

it('[EVAL-R035] [EVAL-R038] [API-R078] dynamic sites move on a fixed time-zero surface through repeated seeks', () => {
  const text = `startshape WORLD
rule WORLD : MOVE dynamic { DROP {} }
rule MOVE fps 1 { FRAME {} FRAME {x .25} }
rule RISE fps 1 { FRAME {} FRAME {y 2} }
${simple.replace('startshape DROP', '').replace('rule LAND {', 'rule LAND : RISE {').replace('ANCHOR["base"] {}', 'TILE["base"] {}')}`;
  const view = createModeler({ backend: fakeBackend() });
  try {
    const sample = compileGeometry(text, { time: 1, captureProjectionTargets: ['LAND'] });
    expect(sample.ok && sample.projectionTargets?.get('LAND')?.positions[1]).toBe(1);
    expect(sample.anchors?.[0]?.position).toEqual([0.25, 1, 0]);
    expect(view.compile(text).diagnostics).toEqual([]);
    for (const t of [0, 0.5, 1, 0.5, 0]) {
      view.seek(t);
      expect(view.getAnchor('base')?.position).toEqual([t * 0.25, 1, 0]);
      expect(view.getGeometry().positions.slice(0, 3)).toEqual(
        new Float32Array([t * 0.25 - 1, 1, -1]),
      );
    }
  } finally {
    view.dispose();
  }
});

it('[EVAL-R038] a gap does not consume a body selector or a projected anchor', () => {
  const input = `startshape MAIN
selector ITEM sequential
rule MAIN * PATH : project(TILE,0,-1,0) { ITEM {} }
rule PATH { KEY {x -.25} KEY {x 2} KEY {x .25} }
rule KEY { FRAME {y 1} }
rule ITEM { ANCHOR["first"] {} }
rule ITEM { ANCHOR["second"] {} }
${tile}`;
  expect(compileGeometry(input).anchors?.map((a) => a.name)).toEqual(['first', 'second']);
});

it('[LANG-R048] [EVAL-R036] accepts a resampled alias and keeps animated children on projected sites', () => {
  const input = `startshape MAIN
rule MAIN * SITES : project(TILE, 0,-1,0) { CHILD {} }
rule SITES = resample(PATH,2)
rule PATH { KEY {x -.25} KEY {x .25} }
rule KEY { FRAME {y 5} }
rule CHILD : MOTION { BALL["child"] {s .1} }
rule MOTION fps 1 { FRAME {} FRAME {y 1} }
${tile}`;
  expect(positions(input, { time: 0.5 })).toEqual([
    [-0.25, 0.5, 0],
    [0, 0.5, 0],
    [0.25, 0.5, 0],
  ]);
});

it('[API-R078] captures reached targets in resolution order without rebuilding them', async () => {
  const source = `startshape WORLD
rule WORLD dynamic { DROP {} DROP {} EMPTY {} OTHER {} }
rule EMPTY * P : project(VOID) {}
rule VOID {}
rule OTHER * P : project(TILE) {}
${simple.replace('startshape DROP', '')}`;
  const spy = vi.spyOn(surfaces, 'createSurfaceIndex');
  try {
    const names = ['VOID', 'LAND', 'MISSING', 'LAND'];
    const r = compileGeometry(source, { captureProjectionTargets: names, time: 1 });
    if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
    expect(spy).toHaveBeenCalledTimes(3);
    expect([...(r.projectionTargets?.keys() ?? [])]).toEqual(['LAND', 'VOID']);
    expect(r.projectionTargets?.get('LAND')).toBe(spy.mock.calls[0]?.[0]);
    expect(r.projectionTargets?.get('LAND')?.positions).toEqual(
      compileGeometry(simple.replace('startshape DROP', 'startshape LAND')).geometry?.positions,
    );
    expect(r.projectionTargets?.get('VOID')?.positions).toHaveLength(0);
    expect(r.geometry.positions).toHaveLength(0);
    const asyncResult = await compileGeometryAsync('import "a" as K\nstartshape K.DROP', {
      resolver: { resolve: () => simple },
      captureProjectionTargets: ['K.LAND'],
    });
    expect(asyncResult.ok && asyncResult.projectionTargets?.get('K.LAND')?.positions[1]).toBe(1);
  } finally {
    spy.mockRestore();
  }
});

it('[API-R079] isolates and validates capture with no partial output', async () => {
  expect(compileGeometry(simple)).not.toHaveProperty('projectionTargets');
  expect(compileGeometry(simple, { captureProjectionTargets: [] })).toHaveProperty(
    'projectionTargets',
    new Map(),
  );
  const hole = Object.setPrototypeOf(new Array(1), ['LAND']);
  for (const value of [null, 1, 'LAND', [''], ['LAND', 9], new Array(1), hole]) {
    const r = compileGeometry(simple, { captureProjectionTargets: value as string[] });
    expect(r).toMatchObject({
      ok: false,
      geometry: null,
      anchors: null,
      diagnostics: [{ code: 'API-E004' }],
    });
    expect(r).not.toHaveProperty('projectionTargets');
  }
  const opts = { captureProjectionTargets: ['LAND'] };
  const failed = await compileGeometryAsync(
    simple.replace('ANCHOR["base"] {}', 'MISSING {}'),
    opts,
  );
  expect(failed.ok).toBe(false);
  expect(failed).not.toHaveProperty('projectionTargets');
  const visible = simple.replace('ANCHOR["base"] {}', 'TILE {}');
  const r = compileGeometry(visible, opts);
  if (!r.ok) throw Error('capture failed');
  const land = r.projectionTargets?.get('LAND');
  if (!land) throw Error('missing target');
  land.positions.fill(42);
  expect(r.geometry.positions[1]).toBe(1);
  const next = compileGeometry(visible, opts);
  expect(next.ok && next.projectionTargets?.get('LAND')?.positions[1]).toBe(1);
});
