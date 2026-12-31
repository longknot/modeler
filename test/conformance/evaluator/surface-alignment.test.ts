import { expect, it, vi } from 'vitest';
import * as surfaces from '../../../src/api/surface.js';
import { type Vec3, compileGeometry, createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument, validateDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { bound, value } from '../api/model-fixtures.js';
import { lowerOk, parseOk } from '../params/helpers.js';

const tile = 'rule TILE { VERTEX {x -1 z -1} VERTEX {z 1} VERTEX {x 1 z -1} }';
const root = Math.SQRT1_2;

function near(actual: Vec3 | undefined, expected: Vec3) {
  expect(actual).toEqual(expected.map((x) => expect.closeTo(x, 6)));
}

function compile(source: string) {
  const result = compileGeometry(source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result;
}

it('[LANG-R049] parses contextual wrappers and rejects malformed forms', () => {
  const source = 'rule A * B : project(surface(K.T),0,-1,0) {}';
  const rule = parseOk(source).statements[0];
  expect(rule?.kind === 'rule' && rule.iterators).toEqual([
    {
      name: 'B',
      mode: 'iterate',
      projection: { target: 'K.T', alignNormal: true, direction: [0, -1, 0] },
      span: { start: 7, end: source.indexOf(' {'), line: 1, column: 8 },
    },
  ]);
  for (const target of [
    'surface()',
    'surface(T,U)',
    'surface(surface(T))',
    'Surface(T)',
    'surface(T',
    'surface(T),0,1',
  ]) {
    const error = parse(`rule A * B\n: project(${target}) {}`).diagnostics[0];
    expect(error, target).toMatchObject({ code: 'LANG-E014', span: { line: 2 } });
  }
  expect(parse('rule A * B : project(surface(T),0,0,0) {}').diagnostics[0]?.code).toBe('LANG-E013');
  expect(parse('rule A : B : project(surface(T)) {}').diagnostics[0]?.code).toBe('LANG-E014');
});

it('[IR-R051] qualifies and round trips aligned and plain projections', () => {
  const kit = `rule surface { TILE {rx 45} }
rule P { FRAME {y 1} }
rule A * P : project(surface(surface),0,-1,0) { ANCHOR["p"] {y 1} }
rule B * P : project(surface) {}
${tile}`;
  const source = 'import "kit" as K\nstartshape K.A';
  const options = { resolver: { resolve: () => kit } };
  const { document } = lowerOk(source, options);
  const a = document.scene.rules.find((r) => r.name === 'K.A');
  const b = document.scene.rules.find((r) => r.name === 'K.B');
  const iterator = a?.iterators[0];
  expect(iterator?.projection).toEqual({
    target: 'K.surface',
    alignNormal: true,
    direction: [0, -1, 0],
  });
  expect(b?.iterators[0]?.projection).toStrictEqual({ target: 'K.surface' });
  expect(parseDocument(serializeDocument(document))).toEqual({
    ok: true,
    value: document,
    diagnostics: [],
  });
  near(compileGeometry(source, options).anchors?.[0]?.position, [0, root, root]);
  for (const alignNormal of [false, null, 1, 'true', {}]) {
    const projection = { ...iterator?.projection, alignNormal };
    const rules = [{ ...a, iterators: [{ ...iterator, projection }] }];
    expect(validateDocument({ ...document, scene: { ...document.scene, rules } })).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'IR-E002' }],
    });
  }
});

it('[EVAL-R042] transports a composed heading and local offsets on a slope', () => {
  const source = `startshape WORLD
evalmode dfs
rule WORLD { DROP {y 2 rx 30} }
rule DROP * P : project(surface(LAND),0,-1,0) {
  ANCHOR["base"] {} ANCHOR["up"] {y 1} ANCHOR["forward"] {z 1}
  MATERIAL { basecolor .1 .3 .4 } TILE {}
}
rule LAND { TILE {rx 45} }
rule P { FRAME {ry 45 s 2 R .3 u .4} }
${tile}`;
  const aligned = compile(source);
  const plain = compile(source.replace('surface(LAND)', 'LAND'));
  const [base, up, forward] = aligned.anchors;
  expect(base?.position).toEqual(plain.anchors[0]?.position);
  expect(base?.scale).toBe(2);
  near(up?.position, [0, 2 * root, 2 * root]);
  near(forward?.position, [2 * root, -1, 1]);
  near(plain.anchors[1]?.position, [0, Math.sqrt(3), 1]);
  expect(aligned.geometry.positions).not.toEqual(plain.geometry.positions);
  expect(aligned.geometry.colors).toEqual(plain.geometry.colors);
  expect(aligned.geometry.weights).toEqual(plain.geometry.weights);
  expect(aligned.geometry.materials).toEqual(plain.geometry.materials);
  const mirrored = compile(source.replace('s 2 R', 's -2 R'));
  expect(mirrored.anchors[0]?.scale).toBe(-2);
  expect(mirrored.anchors[0]?.rotation).toEqual(base?.rotation);
  near(mirrored.anchors[1]?.position, [0, -2 * root, -2 * root]);
});

it('[EVAL-R042] follows winding on both sides and resolves opposite up', () => {
  const source = `startshape DROP
evalmode dfs
rule DROP * P : project(surface(LAND)) { ANCHOR["up"] {y 1} ANCHOR["forward"] {z 1} }
rule LAND { VERTEX {x -1 z -1} VERTEX {x 1 z -1} VERTEX {z 1} }
rule P { FRAME {y 1 ry 30} }`;
  for (const [y, ray] of [
    [1, ''],
    [1, ',0,-1,0'],
    [-1, ',0,1,0'],
    [0, ',0,1,0'],
  ] as const) {
    const result = compile(
      source.replace('y 1 ry', `y ${y} ry`).replace('surface(LAND)', `surface(LAND)${ray}`),
    );
    near(result.anchors[0]?.position, [0, -1, 0]);
    near(result.anchors[1]?.position, [0.5, 0, Math.sqrt(3) / 2]);
  }
  // Opposite within tolerance keeps forward. Just outside, shortest tilt
  // about X rotates forward toward -Z instead.
  for (const [angle, z] of [
    ['1e-11', 1],
    ['1e-9', -1],
    ['180', -1],
  ] as const) {
    const result = compile(source.replace('ry 30', `rx ${angle}`));
    near(result.anchors[0]?.position, [0, -1, 0]);
    near(result.anchors[1]?.position, [0, 0, z]);
  }
});

it('[EVAL-R042] moves an animated child along the winning face normal at a smooth pole', () => {
  const model = bound(`startshape DROP
rule DROP * SEEDS : project(surface(GLOBE)) { CHILD {} }
rule SEEDS { FRAME {y 2} }
rule CHILD : MOTION { BALL["bud"] {s .1} }
rule MOTION fps 1 { FRAME {} FRAME {y 1} }
rule GLOBE { BALL {} }`);
  try {
    const globe = value(model.surface('GLOBE'));
    const hit = globe.closestPoint([0, 2, 0]);
    if (!hit) throw Error('Expected sphere hit');
    const [x, y, z] = hit.geometricNormal;
    expect(hit.position).toEqual([0, 1, 0]);
    // At the pole the smooth normal is vertical. Several triangles tie,
    // so using the selected triangle's winding gives a measurable tilt.
    expect(Math.hypot(x, z)).toBeGreaterThan(0.01);
    near(model.sample({ time: 0.5 }).anchors?.[0]?.position, [x / 2, 1 + y / 2, z / 2]);
  } finally {
    model.dispose();
  }
});

it('[EVAL-R043] shares displaced hits and capture across modes and skips misses', () => {
  const source = `startshape WORLD
evalmode dfs
rule WORLD { PLAIN {} ALIGNED {} }
rule LAND {
  MATERIAL {displacement "H" midpoint 0 subdivision 1}
  VERTEX {v 1} VERTEX {z 1} VERTEX {x 1 u 1 v 1}
}
rule SITES { KEY {x 3} KEY {x .6 z .1} }
rule KEY { FRAME {y 4} }
rule PLAIN * SITES : project(LAND,0,-1,0) { ANCHOR["plain"] {} }
rule ALIGNED * SITES : project(surface(LAND),0,-1,0) { ANCHOR["base"] {} ANCHOR["tip"] {y 1} }`;
  const model = bound(source, {
    heightMaps: { H: { width: 2, height: 2, data: Float32Array.of(0, 1, 0, 1) } },
  });
  const spy = vi.spyOn(surfaces, 'createSurfaceIndex');
  try {
    const land = value(model.surface('LAND'));
    const hit = land.raycast({ origin: [0.6, 4, 0.1], direction: [0, -1, 0] });
    if (!hit) throw Error('Expected terrain hit');
    near(hit.geometricNormal, [-root, root, 0]);
    const scene = model.sample({ captureProjectionTargets: ['LAND'] });
    if (!scene.ok) throw Error(JSON.stringify(scene.diagnostics));
    expect(scene.anchors.map((a) => a.name)).toEqual(['plain', 'base', 'tip']);
    expect(scene.anchors[0]?.position).toEqual(hit.position);
    expect(scene.anchors[1]?.position).toEqual(hit.position);
    near(scene.anchors[2]?.position, [0.6 - root, 0.6 + root, 0.1]);
    expect(scene.projectionTargets?.get('LAND')).toEqual(land.getGeometry());
    expect(spy).toHaveBeenCalledTimes(1);
  } finally {
    spy.mockRestore();
    model.dispose();
  }
});

it('[EVAL-R043] resamples dynamic sites deterministically', () => {
  const source = `startshape WORLD
duration 1
rule WORLD : MOVE dynamic { DROP {} }
rule MOVE fps 1 { FRAME {} FRAME {x 3} }
rule DROP * P : project(surface(LAND),0,-1,0) { TILE["tip"] {y 1} }
rule P { FRAME {y 2} }
rule LAND { TILE {} TILE {x 3 rx 45} }
${tile}`;
  expect(compileGeometry(source.replace('MOVE dynamic', 'MOVE')).diagnostics[0]?.code).toBe(
    'ANIM-E005',
  );
  const view = createModeler({ backend: fakeBackend() });
  try {
    expect(view.compile(source).diagnostics).toEqual([]);
    for (const t of [0, 1, 0, 1]) {
      view.seek(t);
      near(view.getAnchor('tip')?.position, t ? [3, root, root] : [0, 1, 0]);
    }
  } finally {
    view.dispose();
  }
});
