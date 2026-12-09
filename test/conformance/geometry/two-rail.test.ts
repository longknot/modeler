import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { FontResources } from '../../../src/fonts/types.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

const square = 'VERTEX {x .1 y .1} VERTEX {x .9 y .1} VERTEX {x .9 y .9} VERTEX {x .1 y .9} CLOSE';

const rails =
  'rule A {VERTEX {u 0} VERTEX {u 1 x 2}} rule B {VERTEX {u 0 y 1} VERTEX {u 1 x 2 y 2}}';

const source = (body = square, guides = rails) =>
  `startshape MAIN\nrule MAIN {LINETO(P) {z .3}}\nrule P {RAILWARP(A,B) {UVRECT(0,0,1,1) ${body}} CAP}\n${guides}`;

function document(s: string) {
  const p = parse(s);
  if (!p.ok) throw Error(JSON.stringify(p.diagnostics));
  const l = lowerProgram(p.ast, s);
  if (!l.ok) throw Error(JSON.stringify(l.diagnostics));
  return l.document;
}

function run(s: string, fonts?: FontResources) {
  return evaluate(document(s).scene, {
    seed: 0,
    t: 0,
    rng: createMulberry32(),
    ...(fonts ? { fonts } : {}),
  });
}

it('[LANG-R026] syntax and shadowing', () => {
  expect(parse(source()).ok).toBe(true);
  for (const bad of ['RAILWARP(A) {}', 'RAILWARP(A,B)', 'UVRECT(0,0,0,1)', 'UVRECT(0,0,1,1) {}'])
    expect(parse(`startshape M\nrule M {${bad}}`).ok).toBe(false);
  expect(parse('startshape M\nrule M {RAILWARP} rule RAILWARP {}').ok).toBe(true);
});

it('[IR-R036] roundtrip and malformed metadata', () => {
  const d = document(source());
  expect(validateDocument(d).ok).toBe(true);
  const json = JSON.stringify(d);
  expect(json).toContain('"lower":"A"');
  expect(validateDocument(JSON.parse(json.replace('"lower":"A"', '"lower":3'))).ok).toBe(false);
  expect(
    validateDocument(JSON.parse(json.replace('"uvrect":[0,0,1,1]', '"uvrect":[0,0,0,1]'))).ok,
  ).toBe(false);
});

it('[EVAL-R024] scopes, isolation, BFS, limits and errors', () => {
  const a = run(source());
  expect(a.ok).toBe(true);
  expect(run(`evalmode bfs\n${source('S')}\nrule S {${square}}`)).toEqual(a);
  for (const body of [
    `CAP ${square}`,
    `RAILWARP(A,B) {UVRECT(0,0,1,1) ${square}}`,
    `UVRECT(0,0,1,1) ${square}`,
  ])
    expect(run(source(body)).ok).toBe(false);
  expect(run(source(square, rails.replace('rule A', 'rule UNKNOWN'))).ok).toBe(false);
  expect(run('startshape M\nrule M {RAILWARP(X,Y) {UVRECT(0,0,1,1)}}').ok).toBe(true);
  expect(run(source().replace('UVRECT(0,0,1,1)', '')).ok).toBe(false);
  expect(
    run(`maxiter 2\n${source(square, rails.replace('VERTEX {u 0}', '3*{} VERTEX {u 0}'))}`).ok,
  ).toBe(false);
});

it('[GEO-R030] mapping, holes, normals and invalid geometry', () => {
  const r = run(
    source(
      `CONTOUR {${square}} CONTOUR {VERTEX {x .3 y .3} VERTEX {x .3 y .7} VERTEX {x .7 y .7} VERTEX {x .7 y .3} CLOSE}`,
    ),
  );
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  expect(buildGeometry(r.stream).ok).toBe(true);
  expect(r.stream.lineProfiles?.P?.contours).toHaveLength(2);
  expect(
    r.stream.lineProfiles?.P?.contours?.[0]?.points.some(
      (p) => Math.abs(p.position[0] - 0.2) < 1e-8 && Math.abs(p.position[1] - 0.11) < 1e-8,
    ),
  ).toBe(true);
  for (const g of [
    rails.replace('u 1 x 2}', 'u 0 x 2}'),
    rails.replace('u 1 x 2 y 2', 'u 1 x 2 y -1'),
    rails.replace('u 0 y 1', 'u 0 y 1 z 1'),
  ])
    expect(run(source(square, g)).ok).toBe(false);
  expect(run(source(square.replace('x .9', 'x 1.1'))).ok).toBe(false);
});

it('[EVAL-R024] empty glyphs, external UVRECT, rail helpers and frame isolation', () => {
  const fonts = { f: { outline: () => [] } };
  expect(run(source('GLYPHS("f", "")'), fonts).ok).toBe(true);
  expect(
    run(source().replace('UVRECT(0,0,1,1)', 'GLYPHS("f", "") UVRECT(0,0,1,1)'), fonts).ok,
  ).toBe(false);
  const outside = source().replace('RAILWARP(A,B)', 'UVRECT(0,0,1,1) RAILWARP(A,B)');
  expect(run(outside).ok).toBe(false);
  expect(run(source(square, rails.replace('rule A {', 'rule A {HELPER} rule HELPER {'))).ok).toBe(
    true,
  );
});

it('[GEO-R030] reflected frames preserve outward normals and reject collapsed output', () => {
  const positive = run(source());
  const negative = run(source().replace('RAILWARP(A,B)', 'WARP {s -1}} rule WARP {RAILWARP(A,B)'));
  expect(positive.ok).toBe(true);
  expect(negative.ok).toBe(true);
  if (!positive.ok || !negative.ok) return;
  const a = positive.stream.lineProfiles?.P?.contours?.[0]?.points;
  const b = negative.stream.lineProfiles?.P?.contours?.[0]?.points;
  expect(a?.length).toBe(b?.length);
  a?.forEach((p, i) => {
    expect(b?.[i]?.position[0]).toBeCloseTo(-p.position[0], 10);
    expect(b?.[i]?.normal[0]).toBeCloseTo(-p.normal[0], 10);
    expect(b?.[i]?.normal[1]).toBeCloseTo(-p.normal[1], 10);
  });
  expect(run(source().replace('RAILWARP(A,B)', 'WARP {s 0}} rule WARP {RAILWARP(A,B)')).ok).toBe(
    false,
  );
});

it('[IR-R036] rejects missing metadata, wrong owners and nonfinite rectangles', () => {
  const json = JSON.stringify(document(source()));
  for (const altered of [
    json.replace('"RAILWARP"', '"LINETO"'),
    json.replace('"uvrect":[0,0,1,1]', '"uvrect":[0,0,1e309,1]'),
    json.replace('"uvrect":[0,0,1,1]', '"unrelated":[0,0,1,1]'),
  ])
    expect(validateDocument(JSON.parse(altered)).ok).toBe(false);
});

it('[EVAL-R024] helper depth limits remain effective inside rails', () => {
  const d = document(
    source(
      square,
      rails.replace('rule A {', 'rule A {RECURSE} rule RECURSE {RECURSE} rule UNUSED {'),
    ),
  );
  const r = evaluate(d.scene, { seed: 0, t: 0, rng: createMulberry32(), limits: { depth: 20 } });
  expect(r.ok).toBe(false);
  if (!r.ok) expect(r.diagnostics[0]?.code).toBe('EVAL-E003');
});

it('[EVAL-R024] seeded rail choices and enclosing attributes remain deterministic', () => {
  const guides =
    'rule A {VERTEX {u 0} END} rule END {VERTEX {u 1 x 2}} rule END {VERTEX {u 1 x 3}} rule B {VERTEX {u 0 y 1} VERTEX {u 1 x 2 y 2}}';
  const s = source(square, guides).replace(
    'RAILWARP(A,B)',
    'WARP {x 4 R .25 u .4}} rule WARP {RAILWARP(A,B)',
  );
  const a = run(s);
  expect(a.ok).toBe(true);
  expect(run(s)).toEqual(a);
  if (!a.ok) return;
  const points = a.stream.lineProfiles?.P?.contours?.[0]?.points;
  expect(points?.length).toBeGreaterThan(100);
  expect(
    points?.every((p) => p.color[0] === 0.25 && p.weight[0] === 0.4 && p.position[0] > 4),
  ).toBe(true);
});
