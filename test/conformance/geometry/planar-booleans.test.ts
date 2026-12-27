import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { compileGeometry } from '../../../src/index.js';
import {
  type LineProfile,
  parseCommandStream,
  parseDocument,
  serializeCommandStream,
  serializeDocument,
  validateCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { lowerFail, lowerOk, parseOk } from '../params/helpers.js';
import { stream, geometry, geometryError } from './linerule-helpers.js';

function box(x = 0, y = 0, w = 2, h = 2, reverse = false) {
  const coords = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  return `${(reverse ? coords.reverse() : coords).map(([a, b]) => `VERTEX {x ${a} y ${b}}`).join(' ')} CLOSE`;
}
const shapes = `rule A {${box()} CAP}
rule B {${box(1)}}
rule C {${box(0.5)}}`;
function scene(expr: string, defs = shapes) {
  return `startshape S
rule S { MOVETO {} LINETO(RESULT) {z 1} }
rule RESULT = ${expr}
${defs}`;
}
function profile(expr: string, defs = shapes) {
  const result = stream(scene(expr, defs)).lineProfiles?.RESULT;
  if (!result) throw Error('Missing result');
  return result;
}
function area(p: LineProfile) {
  return p.contours?.reduce(
    (sum, { points }) =>
      sum +
      points.reduce((s, a, i) => {
        const b = points[(i + 1) % points.length];
        if (!b) throw Error('missing point');
        return s + (a.position[0] * b.position[1] - a.position[1] * b.position[0]) / 2;
      }, 0),
    0,
  );
}
it('[LANG-R044] parses nested variadic calls and rejects malformed syntax', () => {
  const source = 'rule CUT = difference(A, profile(B), union(A,C))';
  const node = parseOk(source).statements[0];
  expect(node).toMatchObject({
    kind: 'booleanExpression',
    name: 'CUT',
    value: {
      op: 'difference',
      operands: [
        { kind: 'profileReference', name: 'A', span: { column: 23 } },
        { kind: 'profileSource', name: 'B', span: { column: 34 } },
        { kind: 'booleanCall', op: 'union' },
      ],
    },
  });
  expect(parseOk('rule union {}\nrule A = union').statements[1]?.kind).toBe('trackExpression');
  for (const bad of [
    'xor()',
    'union(P)',
    'intersect(,P)',
    'difference(P,Q,)',
    'xor(P,\nQ)',
    'union(P,profile())',
    'union(P,Q) extra',
    'union(P,Q',
    `${'union(P,'.repeat(65)}P${')'.repeat(65)}`,
  ]) {
    expect(parse(`rule X = ${bad}`).diagnostics[0]).toMatchObject({
      code: 'LANG-E014',
      span: expect.anything(),
    });
  }
});

it('[LANG-R045] resolves lexical profiles and rejects incompatible dependencies', () => {
  const part = `rule CUT = intersect(LEFT,profile(B))
rule LEFT = profile(A)
${shapes}`;
  const root = `import "part" as Kit
linerule OTHER
rule OTHER = Kit.CUT
startshape S
rule S {MOVETO {} ALINETO {z 1}}`;
  const resolver = { resolve: () => part };
  const sceneDef = lowerOk(root, { resolver }).document.scene;
  expect(sceneDef.settings.linerule).toBe('Kit.CUT');
  expect(sceneDef.profileOperations).toEqual([
    { name: 'Kit.CUT', op: 'intersect', operands: ['Kit.A', 'Kit.B'] },
  ]);
  expect(compileGeometry(root, { resolver }).ok).toBe(true);
  expect(
    lowerFail(root, {
      resolver: { resolve: () => part.replace('profile(B)', 'profile(UNKNOWN)') },
    }),
  ).toMatchObject({ code: 'LANG-E016', sourceId: 1, span: { line: 1 } });
  for (const bad of [
    'union(P,A)',
    'union(P,UNKNOWN)',
    'union(P,TRACK)',
    'intersect(P,profile(TRACK))',
    'xor(P,OUT)',
    'difference(OUT,P)',
  ]) {
    expect(
      lowerFail(`${shapes}\nrule P = profile(A)\nrule TRACK = B\nrule OUT = ${bad}`).code,
    ).toBe('LANG-E016');
  }
  for (const bad of [
    'rule T = rotation(RESULT)',
    'rule T * RESULT {}',
    'rule S2 {RESULT {}}',
    'rule RESULT {}',
    'startshape RESULT',
  ]) {
    expect(lowerFail(`${scene('union(profile(A),profile(B))')}\n${bad}`).code).toBe('LANG-E016');
  }
  const chain = Array.from({ length: 65 }, (_, i) => `rule P${i + 1} = union(P${i},P0)`);
  const base = `${shapes}\nrule P0 = profile(A)\n`;
  expect(lowerFail(base + chain.join('\n')).code).toBe('LANG-E016');
  expect(
    lowerOk(base + chain.slice(0, 64).join('\n')).document.scene.profileOperations,
  ).toHaveLength(64);
});

it('[IR-R046] round-trips the graph and polygon groups and rejects malformed IR', () => {
  const src = scene('xor(intersect(profile(A),profile(C)),profile(B))');
  const doc = lowerOk(src).document;
  expect(parseDocument(serializeDocument(doc)).value).toEqual(doc);
  const ops = doc.scene.profileOperations;
  if (!ops?.[0]) throw Error('expected operations');
  expect(ops).toHaveLength(2);
  for (const bad of [
    { op: 'bad' },
    { operands: ['A'] },
    { operands: ['A', 'RESULT'] },
    { name: 'A' },
    { name: '' },
  ]) {
    expect(
      validateDocument({
        ...doc,
        scene: { ...doc.scene, profileOperations: [{ ...ops[0], ...bad }] },
      }).diagnostics[0]?.code,
    ).toBe('IR-E002');
  }
  const output = stream(src);
  expect(Object.keys(output.lineProfiles ?? {})).toEqual(['RESULT']);
  expect(parseCommandStream(serializeCommandStream(output)).value).toEqual(output);
  for (const polygonStarts of [[], [1], [0, 0], [0, 2], [0, 1.5]]) {
    const lineProfiles = { RESULT: { ...output.lineProfiles?.RESULT, polygonStarts } };
    expect(validateCommandStream({ ...output, lineProfiles }).diagnostics[0]?.code).toBe('IR-E002');
  }
});

it('[EVAL-R031] caches sources per sample and tracks shared and animated dependencies', () => {
  const defs = `${shapes}\nrule A {${box(0, 0, 3)}}`;
  const src = scene('union(P,P,profile(A))', `${defs}\nrule P = intersect(profile(A),profile(B))`);
  const measure = (s: string) => {
    const rng = createMulberry32();
    let n = 0;
    const sceneDef = lowerOk(s).document.scene;
    const run = () =>
      evaluate(sceneDef, {
        seed: 7,
        t: 0,
        rng: {
          reset: rng.reset,
          next: () => {
            n++;
            return rng.next();
          },
        },
      });
    const first = run();
    expect(first.ok).toBe(true);
    const draws = n;
    expect(run()).toEqual(first);
    expect(n).toBe(2 * draws);
    return draws;
  };
  // The baseline evaluates S and both procedural sources once each.
  const expected = measure(
    scene('profile(A)', defs).replace('LINETO(RESULT)', 'LINETO(B) {z 1} LINETO(RESULT)'),
  );
  expect(expected).toBeGreaterThan(0);
  expect(measure(src)).toBe(expected);
  const body = scene('union(profile(A),profile(B))');
  const shared = body.replace('rule S {', 'rule S shared {').replace('{z 1}', '{z 1} NEWLINE {}');
  expect(compileGeometry(shared).ok).toBe(true);
  expect(compileGeometry(shared.replace('NEWLINE {}', '')).diagnostics[0]?.code).toBe('IR-E006');
  const moving = `${body.replace('rule A {', 'rule A : TRACK {')}\nrule TRACK fps 1 {FRAME {} FRAME {s 2}}`;
  expect(geometryError(moving)).toBe('ANIM-E003');
  const dynamic = moving.replace('rule S {', 'rule S dynamic {');
  expect(geometry(dynamic, 0).positions).not.toEqual(geometry(dynamic, 0.5).positions);
});

it('[GEO-R076] validates closed XY sources and normalizes winding', () => {
  for (const bad of [
    'VERTEX {} VERTEX {x 1}',
    'VERTEX {} CLOSE',
    `z 1 ${box()}`,
    'VERTEX {} VERTEX {x 2 y 2} VERTEX {y 2} VERTEX {x 2} CLOSE',
    `CONTOUR {${box()}} CONTOUR {${box(1)}}`,
  ]) {
    const src = scene('union(profile(BAD),profile(A))', `${shapes}\nrule BAD {${bad}}`);
    expect(geometryError(src)).toBe('GEO-E005');
    expect(compileGeometry(src.replace('LINETO(RESULT) {z 1}', 'BALL {}')).ok).toBe(true);
  }
  for (const reversed of [true, false]) {
    const defs = `rule A {CONTOUR {${box()}} CONTOUR {${box(0.5, 0.5, 1, 1, reversed)}}}
 rule B {${box(0, 0, 2, 2, true)}}`;
    expect(area(profile('intersect(profile(A),profile(B))', defs))).toBe(reversed ? 3 : 4);
  }
});

it('[GEO-R077] combines overlapping, coincident and contained regions deterministically', () => {
  const args = '(profile(A),profile(B),profile(C))';
  for (const [op, expected] of [
    ['union', 6],
    ['intersect', 2],
    ['difference', 1],
    ['xor', 4],
  ] as const) {
    const result = profile(op + args);
    expect(area(result)).toBe(expected);
    expect(profile(op + args)).toEqual(result);
    if (op !== 'difference')
      expect(profile(`${op}(profile(C),profile(A),profile(B))`)).toEqual(result);
  }
  expect(area(profile('intersect(profile(A),profile(A))'))).toBe(4);
  expect(area(profile('xor(profile(A),profile(A),profile(A))'))).toBe(4);
  expect(
    area(profile('union(profile(A),profile(B))', `rule A {${box()}} rule B {${box(2)}}`)),
  ).toBe(8);
  const nested = profile(
    'difference(profile(A),profile(B),profile(C))',
    `rule A {${box(0, 0, 6, 6)}} rule B {${box(1, 1, 1, 1)}} rule C {${box(4, 4, 1, 1)}}`,
  );
  expect(area(nested)).toBe(34);
  expect(nested.contours?.map((c) => c.points[0]?.position)).toEqual([
    [0, 0, 0],
    [1, 1, 0],
    [4, 4, 0],
  ]);
});

it('[GEO-R078] sweeps hollow, touching and empty results', () => {
  const defs = `rule A {${box()} CAP} rule B {${box(0.5, 0.5, 1, 1)}}`;
  const hollow = 'difference(profile(A),profile(B))';
  const mesh = geometry(scene(hollow, defs));
  expect(mesh.positions.length / 12).toBe(32);
  expect(profile(hollow, defs)).toMatchObject({ cap: true, polygonStarts: [0] });
  const cut = profile(hollow, defs).contours?.[1]?.points[0];
  expect(cut).toMatchObject({ color: [0, 0, 0, 0], weight: [0, 0, 0, 0] });
  expect(cut?.normal[0]).toBeCloseTo(Math.SQRT1_2);
  for (const coords of [
    [2, 0],
    [2, 2],
    [3, 3],
  ] as const) {
    const separated = `rule A {${box()} CAP} rule B {${box(coords[0], coords[1])}}`;
    const empty = 'intersect(profile(A),profile(B))';
    expect(profile(empty, separated)).toMatchObject({
      cap: false,
      contours: [],
      polygonStarts: [],
    });
    expect(geometry(scene(empty, separated)).positions).toHaveLength(0);
    expect(profile(`union(${empty},profile(B))`, separated).cap).toBe(false);
  }
  for (const [op, x, y] of [
    ['union', 2, 2],
    ['xor', 1, 1],
  ] as const) {
    const touching = `rule A {${box()} CAP} rule B {${box(x, y)}}`;
    const expr = `${op}(profile(A),profile(B))`;
    expect(profile(expr, touching).polygonStarts).toEqual([0, 1]);
    expect(geometry(scene(expr, touching)).positions.length).toBeGreaterThan(0);
  }
});

it('[GEO-R078] caps a procedural flange with six bolt holes and a central bore', () => {
  const defs = `rule DISK {96*{rz 3.75} VERTEX {x 1.6} CLOSE CAP}
rule BORE {64*{rz 5.625} VERTEX {x .68} CLOSE}
rule PATTERN {6*{rz 60} HOLE {x 1.18}}
rule HOLE {CONTOUR {24*{rz 15} VERTEX {x .14} CLOSE}}`;
  const expr = 'difference(profile(DISK),profile(BORE),profile(PATTERN))';
  const region = profile(expr, defs);
  expect(region.polygonStarts).toEqual([0]);
  expect(region.contours).toHaveLength(8);
  const polygonArea = (r: number, n: number) => (n * r * r * Math.sin((2 * Math.PI) / n)) / 2;
  const expected = polygonArea(1.6, 96) - polygonArea(0.68, 64) - 6 * polygonArea(0.14, 24);
  const { positions: p } = geometry(scene(expr, defs));
  const capAreas = [0, 0];
  for (let i = 0; i < p.length; i += 12) {
    const [x = 0, y = 0, z = 0, , u = 0, v = 0, w, , a = 0, b = 0, c] = p.subarray(i, i + 12);
    if (z === w && z === c)
      capAreas[z] = (capAreas[z] ?? 0) + Math.abs((u - x) * (b - y) - (a - x) * (v - y)) / 2;
  }
  expect(capAreas[0]).toBeCloseTo(expected, 5);
  expect(capAreas[1]).toBeCloseTo(expected, 5);
});

it('[GEO-R076] [GEO-R077] preserves an island, curved boundaries and an empty source', () => {
  const defs = `rule A {CONTOUR {${box(0, 0, 6, 6)}} CONTOUR {${box(1, 1, 4, 4, true)}} CONTOUR {${box(2, 2)}} CAP}
rule EMPTY {}
rule CURVE {VERTEX {} BEZIERTO(1,0,1,1,0,1,12) CLOSE}`;
  const result = profile('union(profile(A),profile(EMPTY))', defs);
  expect(result.polygonStarts).toEqual([0, 2]);
  expect(area(result)).toBe(24);
  expect(area(profile('intersect(profile(CURVE),profile(A))', defs))).toBeCloseTo(
    area(profile('union(profile(CURVE),profile(EMPTY))', defs)) ?? -1,
  );
  expect(geometry(scene('difference(profile(A),profile(A))', defs)).positions.length).toBe(0);
});
