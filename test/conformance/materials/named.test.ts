import { expect, it } from 'vitest';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { type LowerOptions, lowerProgram, parse } from '../../../src/language/index.js';
import { TRI, evaluated, geometry, source } from './helpers.js';

function bind(text: string, options: LowerOptions = {}) {
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  return lowerProgram(parsed.ast, text, options);
}

it('[MAT-R019] parses named declarations and uses with precise spans', () => {
  const text = 'Material A : B {}\nrule S { material A MATERIAL B { glossiness .3 } MATERIAL {} }';
  const parsed = parse(text);
  if (!parsed.ok) throw Error(JSON.stringify(parsed.diagnostics));
  const [a, s] = parsed.ast.statements;
  expect(a).toEqual({
    kind: 'materialDeclaration',
    name: 'A',
    nameSpan: { start: 9, end: 10, line: 1, column: 10 },
    parent: { kind: 'identifier', value: 'B', span: { start: 13, end: 14, line: 1, column: 14 } },
    body: { kind: 'material', properties: [], span: { start: 15, end: 17, line: 1, column: 16 } },
    span: { start: 0, end: 17, line: 1, column: 1 },
  });
  if (s?.kind !== 'rule') throw Error('Expected rule');
  expect(s.body.items.map((i) => text.slice(i.span.start, i.span.end))).toEqual([
    'material A',
    'MATERIAL B { glossiness .3 }',
    'MATERIAL {}',
  ]);
  expect(s.body.items[0]).toMatchObject({
    kind: 'material',
    reference: { value: 'A' },
    properties: [],
  });
  expect(s.body.items[1]).toMatchObject({
    reference: { value: 'B' },
    properties: [{ name: 'glossiness' }],
  });
  expect(s.body.items[2]).not.toHaveProperty('reference');
  for (const bad of [
    'material {}',
    'material A : {}',
    'material A',
    'material A : B : C {}',
    'material A { glossiness 1 glossiness 0 }',
    source('material A { bad 1 }'),
  ])
    expect(parse(bad).ok, bad).toBe(false);
});

it('[MAT-R020] binds forward and imported names and diagnoses bad edges', () => {
  const text = source('material GOLD BALL {}', 'material GOLD : BASE {}\nimport "palette"');
  const bound = bind(text, { resolver: { resolve: () => 'material BASE { metallicity 1 }' } });
  if (!bound.ok) throw Error(JSON.stringify(bound.diagnostics));
  const start = text.indexOf('material GOLD');
  expect(bound.document.scene.rules[0]?.body.items[0]).toMatchObject({
    name: 'MATERIAL',
    material: { metallicity: 1 },
    source: { sourceId: 0, start, end: start + 'material GOLD'.length },
  });
  const root = source('BALL {}', 'material A : B {}\nimport "palette"');
  for (const [module, name] of [
    ['material A {}', 'A'],
    ['material B : MISSING {}', 'MISSING'],
    ['material B : A {}', 'A'],
    ['material B : B {}', 'B'],
  ] as const) {
    const r = bind(root, { resolver: { resolve: () => module } });
    const index = module.lastIndexOf(name);
    expect(r, module).toMatchObject({
      ok: false,
      diagnostics: [
        {
          code: 'MAT-E005',
          sourceId: 1,
          span: { start: index, end: index + name.length },
          message: expect.stringContaining(name),
        },
      ],
    });
  }
  expect(bind(source('material gold', 'material GOLD {}'))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MAT-E005', sourceId: 0, span: { line: 2, column: 19 } }],
  });
});

it('[MAT-R020] resolves long forward chains without recursive descent or name collisions', () => {
  const chain = Array.from({ length: 5000 }, (_, i) => `material M${i} : M${i + 1} {}`).join('\n');
  const result = bind(
    source('material S BALL {}', `material S : M0 {}\n${chain}\nmaterial M5000 {ior 2}`),
  );
  expect(result.ok).toBe(true);
  if (result.ok)
    expect(result.document.scene.rules[0]?.body.items[0]).toMatchObject({ material: { ior: 2 } });
});

it('[MAT-R021] composes parameters, inherited texture properties and overrides', () => {
  const text = `param float SHINE = .6\nimport "palette"\n${source(
    'material GOLD { uvscale 2 3 } material GOLD',
    'material GOLD : BASE { glossiness $SHINE }',
  )}`;
  const bound = bind(text, {
    params: { SHINE: 0.75 },
    resolver: { resolve: () => 'material BASE { texture "Brush" uvscale 1 4 glossiness .1 }' },
  });
  if (!bound.ok) throw Error(JSON.stringify(bound.diagnostics));
  const items = bound.document.scene.rules[0]?.body.items;
  expect(items?.[0]).toMatchObject({
    material: { texture: 'Brush', uvScale: [2, 3], glossiness: 0.75 },
  });
  expect(items?.[1]).toMatchObject({
    material: { texture: 'Brush', uvScale: [1, 4], glossiness: 0.75 },
  });
  expect(parseDocument(serializeDocument(bound.document))).toEqual({
    ok: true,
    value: bound.document,
    diagnostics: [],
  });
});

it('[MAT-R021] validates unused or overridden values in the defining source', () => {
  const text = source('BALL {}', 'import "palette"\nmaterial CHILD : BASE {ior 2}');
  for (const [value, code] of [
    ['.1', 'MAT-E002'],
    ['$MISSING', expect.stringMatching(/^PARAM-E/)],
  ] as const) {
    expect(
      bind(text, { resolver: { resolve: () => `material BASE {ior ${value}}` } }),
    ).toMatchObject({ ok: false, diagnostics: [{ code, sourceId: 1 }] });
  }
  expect(bind(source('material A {metallicity 2}', 'material A {}'))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MAT-E002' }],
  });
});

it('[MAT-R022] matches anonymous geometry, scope and material interning', () => {
  const named = source(
    'material BASE BALL { material GOLD { glossiness .3 } } BALL {x 1 material GOLD} BALL {x 2 material COPY} BALL {x 3}',
    `
 material BASE {ior 2}
 material METAL {metallicity 1 glossiness .9}
 material GOLD : METAL {basecolor .9 .6 .2}
 material COPY : GOLD {}
 `,
  );
  const flat = source(
    'MATERIAL {ior 2} BALL {MATERIAL {metallicity 1 glossiness .3 basecolor .9 .6 .2}} BALL {x 1 MATERIAL {metallicity 1 glossiness .9 basecolor .9 .6 .2}} BALL {x 2 MATERIAL {metallicity 1 glossiness .9 basecolor .9 .6 .2}} BALL {x 3}',
  );
  const g = geometry(named);
  expect(g).toEqual(geometry(flat));
  expect(g.materials).toHaveLength(3);
  expect(g.materials?.[2]).toMatchObject({ metallicity: 0, ior: 2, reflectivity: 1 / 9 });
  const layers = geometry(
    source(
      `material A material B ${TRI}`,
      'material A {metallicity 1 texture "T"} material B {texture "" glossiness .1}',
    ),
  );
  expect(layers.materials?.[0]).toMatchObject({ metallicity: 1, glossiness: 0.1 });
  expect(layers.materials?.[0]?.texture).toBeUndefined();
  expect(
    evaluated(
      source(
        'OBJ {}',
        'material M {} rule OBJ : MOVE { BALL {} } rule MOVE { material M FRAME {} }',
      ),
    ),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'MAT-E004' }] });
});
