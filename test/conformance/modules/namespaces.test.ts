import { expect, it } from 'vitest';
import { compileGeometry, createModeler } from '../../../src/index.js';
import { lowerProgram } from '../../../src/language/index.js';
import { loadScene } from '../../../src/scene/index.js';
import { fakeBackend } from '../api/helpers.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';

const files = (sources: Record<string, string>) => ({
  resolver: { resolve: (name: string) => sources[name] },
});
const both = 'import "a" as A\nimport "b" as B\n';

it('[LANG-R037] parses a contextual import alias with the full source span', () => {
  const text = 'import "part" as Oak';
  expect(parseOk(text).statements[0]).toEqual({
    kind: 'import',
    spec: 'part',
    alias: 'Oak',
    span: { start: 0, end: text.length, line: 1, column: 1 },
  });
  expect(parseOk('import "part"').statements[0]).not.toHaveProperty('alias');
  for (const tail of ['as', 'as 3', 'as "X"', 'as A.B', 'as A B', 'as\nX', '\nas X']) {
    expect(lowerFail(`import "a" ${tail}`).code, tail).toBe('LANG-E014');
  }
  expect(compileGeometry('startshape as\nrule as { part.T {} } rule part.T {BALL {}}').ok).toBe(
    true,
  );
});

it('[MOD-R006] composes nested scopes, preserves dotted declarations and source provenance', () => {
  const src = 'import "a" as Kit\nstartshape Kit.MAIN';
  const options = files({
    a: 'import "b"\nrule MAIN { Tool.T {} }',
    b: 'import "c" as Tool\nrule Dotted.Part {}',
    c: 'rule T { BALL {} }',
  });
  const program = parseOk(src);
  const a = lowerOk(src, options);
  const { rules, sources } = a.document.scene;
  expect(rules.map((r) => [r.name, r.source?.sourceId])).toEqual([
    ['Kit.Tool.T', 3],
    ['Kit.Dotted.Part', 2],
    ['Kit.MAIN', 1],
  ]);
  expect(sources.map((s) => s.uri)).toEqual([null, 'a', 'b', 'c']);
  expect(lowerProgram(program, src, options)).toEqual(a);
  expect(program).toEqual(parseOk(src));
  expect(compileGeometry(src, options).ok).toBe(true);
});

it('[MOD-R006] diagnoses reserved prefixes, duplicate aliases, cycles and repeated resource keys', () => {
  const options = files({
    a: 'rule R {}',
    b: 'rule R {}',
    c: 'import "c" as Recursive',
    d: 'rule A.BAD {}',
  });
  for (const source of [
    'rule A.BAD {}\nimport "a" as A',
    'import "a" as A\nparam int A = 1',
    'import "a" as A\nimport "b" as A',
    'import "d"\nimport "a" as A',
  ]) {
    expect(lowerFail(source, options)).toMatchObject({
      code: 'MOD-E004',
      message: expect.stringContaining('A'),
    });
  }
  expect(lowerFail('import "a" as A\nimport "a" as B', options).code).toBe('MOD-E003');
  expect(lowerFail('import "c" as C', options).code).toBe('MOD-E002');
  expect(lowerFail('import "missing" as M', options).code).toBe('MOD-E001');
});

it('[MOD-R007] isolates local rules, selectors, materials, profiles, isosurfaces and scene directives', () => {
  const model = `startshape ALT
duration 99
fps 5
camerarule EYE
lightrule LIGHTS
linerule EDGE
param float Red = .5
material Base {basecolor $Red .2 .3}
material Paint : Base {glossiness .5}
selector ALT sequential
rule ALT { BALL {material Paint} }
rule ALT { BALL {material Base} }
rule EDGE { VERTEX {x -1} VERTEX {x 1} }
isosurface FIELD { xyz -1 1 4 function { x } }
rule BODY { ALT {} MOVETO {} LINETO {z 1} FIELD {} }
rule EYE {FRAME {z -4}}
rule LIGHTS { LIGHT {} }`;
  const options = files({ a: model, b: model });
  const src = `startshape S
duration 4
${both}material Top : B.Paint { metallicity .1 }
rule S { A.BODY {} B.BODY {} BALL {material Top} }`;
  const { rules, selectors, settings } = lowerOk(src, options).document.scene;
  expect(settings).toMatchObject({
    startshape: 'S',
    duration: 4,
    fps: null,
    camerarule: null,
    lightRule: null,
    linerule: null,
  });
  expect(settings.isosurfaces.map((x) => x.name)).toEqual(['A.FIELD', 'B.FIELD']);
  expect(selectors.map((x) => x.name)).toEqual(['A.ALT', 'B.ALT']);
  expect(rules.find((r) => r.name === 'A.BODY')?.body.items).toMatchObject([
    { name: 'A.ALT' },
    { name: 'MOVETO' },
    { name: 'LINETO', profile: 'A.EDGE' },
    { name: 'A.FIELD' },
  ]);
  expect(compileGeometry(src, options).ok).toBe(true);
  expect(
    compileGeometry(
      'import "a" as X\nstartshape X.MAIN\nrule HELPER {BALL {}}',
      files({ a: 'rule MAIN {HELPER {}}' }),
    ).ok,
  ).toBe(false);
  expect(
    lowerFail('rule BEZIERTO {}\nimport "a" as A', files({ a: 'rule T {BEZIERTO(1,2,3,4,5,6)}' }))
      .code,
  ).toBe('MOD-E004');
});

it('[MOD-R007] qualifies animation and numeric operands while retaining global resource keys', () => {
  const src = `param int N = 2 [1,5]
rule T fps $N {FRAME {} FRAME {x $N}}
rule GUIDE {FRAME {} FRAME {z 1}}
rule LINK * T : connect(GUIDE, $N) { MESH("Part") {} }
rule COPY : rotation(resample(T,$N)) {sample(LINK,$N) {}}
rule BOTH $N { $N*{x $N} LINETO(P) {z $N} }
rule P { VERTEX {} BEZIERTO(1,2,3,4,5,6,$N) }
rule EXTRA { RAILWARP(T,GUIDE) { GLYPHS("Typeface","A",.01) } }`;
  const { rules } = lowerOk('import "a" as M', files({ a: src })).document.scene;
  expect(rules.find((x) => x.name === 'M.T')?.fps).toBe(2);
  expect(rules.find((x) => x.name === 'M.LINK')).toMatchObject({
    iterators: [{ name: 'M.T', connections: [{ name: 'M.GUIDE', radius: 2 }] }],
    body: { items: [{ name: 'MESH', mesh: 'Part' }] },
  });
  expect(rules.find((x) => x.name === 'M.COPY')).toMatchObject({
    iterators: [{ name: 'M.T', intervals: 2 }],
    body: { items: [{ name: 'M.LINK', sample: { offset: 2 } }] },
  });
  expect(rules.find((x) => x.name === 'M.BOTH')).toMatchObject({
    weight: 2,
    body: { items: [{ iterations: 2, body: { items: [{ name: 'LINETO', profile: 'M.P' }] } }] },
  });
  expect(rules.find((x) => x.name === 'M.EXTRA')?.body.items[0]).toMatchObject({
    rails: { lower: 'M.T', upper: 'M.GUIDE' },
    body: { items: [{ glyphs: { font: 'Typeface' } }] },
  });
});

it('[MOD-R008] configures the same URI twice and binds qualified params, presets and live values independently', async () => {
  const model = `param float Height = 1 [0,6]
param live float Shift = 0 [-2,2]
preset Tall { Height=5 }
rule TREE { TOP {x $Shift} }
rule TOP shared {BALL {y $Height}}`;
  const source = `${both}startshape S\npreset Pair { A.Height=2, B.Height=4 }\nrule S { A.TREE {} B.TREE {x $A.Height} }`;
  const loaded = await loadScene(
    {
      version: 1,
      source: `data:,${encodeURIComponent(source)}`,
      resources: {
        a: { kind: 'mdg', uri: 'tree.mdg', params: { Height: 2 } },
        b: { kind: 'mdg', uri: 'tree.mdg', params: { Height: 4 } },
      },
    },
    {
      baseURL: 'https://example.test/garden.json',
      load: async () => new TextEncoder().encode(model),
    },
  );
  if (!loaded.ok) throw Error('load failed');
  const view = createModeler({ ...loaded.value, backend: fakeBackend() });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  expect(view.getParams().map((p) => [p.name, p.defaultValue])).toEqual([
    ['A.Height', 2],
    ['A.Shift', 0],
    ['B.Height', 4],
    ['B.Shift', 0],
  ]);
  expect(view.getPresets()).toEqual({
    'A.Tall': { 'A.Height': 5 },
    'B.Tall': { 'B.Height': 5 },
    Pair: { 'A.Height': 2, 'B.Height': 4 },
  });
  const a = view.getGeometry().positions;
  view.setLiveParams({ 'A.Shift': 1 });
  const b = view.getGeometry().positions;
  expect(b[0]).toBeCloseTo(Number(a[0]) + 1);
  expect(b.slice(a.length / 2)).toEqual(a.slice(a.length / 2));
  view.setParams({ 'B.Height': 3 });
  expect(view.compile(source).ok).toBe(true);
  const c = view.getGeometry().positions;
  expect(c[a.length / 2 + 1]).toBeCloseTo(Number(a[a.length / 2 + 1]) - 1);
  view.setParams({ Height: 3 });
  expect(view.compile(source).diagnostics[0]?.code).toBe('PARAM-E003');
  view.dispose();
});
