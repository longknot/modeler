import { afterEach, expect, it, vi } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import * as shared from '../../../src/geometry/shared.js';
import { compileGeometry, createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { scene } from '../animation/retained-helpers.js';
import { fakeBackend } from '../api/helpers.js';

const blade = `rule BLADE shared {
  MOVETO {s .012}
  LINETO(EDGE) {z 52 s 25 v .48 rx 12}
  LINETO(EDGE) {z 2.4 rx 24 s .025 v .52}
}
rule EDGE { VERTEX {x -1 rx -90 ry 18 u -1} VERTEX {x 1 rx -90 ry -18 u 1} }`;
const grove = `startshape GROVE
param float Size = .6 [.1,2]
rule GROVE { 32*{rz 137.51 z -.267} BUD {s $Size} }
rule BUD 3 { BLADE {ry 64 s 1.23 H 2} }
rule BUD 2 { BLADE {ry 46 s .91 R .15} }
${blade}`;
const ordinary = (text: string) => text.replace('BLADE shared', 'BLADE');
afterEach(() => {
  vi.restoreAllMocks();
});

it('[LANG-R036] accepts contextual shared and explicit rigid in either order', () => {
  for (const mode of ['shared', 'shared rigid', 'rigid shared']) {
    const result = parse(`rule FLOWER ${mode} { PETAL {} }`);
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    expect(result.ast.statements[0]).toMatchObject({
      name: 'FLOWER',
      shared: true,
      animationMode: 'rigid',
    });
  }
  expect(
    scene('startshape S\nrule S { shared {} }\nrule shared { BALL {} }').rules[1],
  ).not.toHaveProperty('shared');
});

it('[LANG-R036] rejects incompatible and duplicate header tokens at the offending span', () => {
  for (const mode of [
    'shared shared',
    'shared dynamic',
    'dynamic shared',
    'shared spline',
    '1 shared',
    'fps 1 shared',
    'cyclic shared',
    ': T shared',
    'rigid shared rigid',
  ]) {
    const parsed = parse(`rule PETAL ${mode} {}`);
    expect(parsed.ok, mode).toBe(false);
    expect(parsed.diagnostics[0]).toMatchObject({ code: 'LANG-E009', span: { line: 1 } });
  }
});

it('[IR-R042] preserves the marker in version 1 and rejects malformed metadata', () => {
  const text = serializeDocument({ irVersion: 1, scene: scene(grove) });
  const result = parseDocument(text);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  expect(result.value.scene.rules.find((r) => r.name === 'BLADE')).toMatchObject({
    shared: true,
    animationMode: 'rigid',
  });
  for (const bad of [
    text.replace('"shared":true', '"shared":false'),
    text.replace('"rigid"', '"dynamic"'),
  ]) {
    expect(parseDocument(bad).diagnostics[0]?.code).toBe('IR-E002');
  }
  expect(parseDocument(text.replace('"name":"EDGE"', '"name":"MISSING"')).ok).toBe(false);
});

it('[IR-R042] proves helper and profile closure even for unused declarations', () => {
  for (const helper of [
    'rule PART {PART {}}',
    'rule PART {ROOT {}}',
    'rule PART {} rule PART {}',
    'rule PART dynamic {}',
    'rule PART : T {} rule T { FRAME {} }',
    'rule PART { HASH {} }',
    'rule PART { POP {} }',
    'rule PART { ALINETO {x 2} }',
    'rule PART { BALL {x $X} }',
    'rule PART { LINETO(P) {} } rule P { PART {} }',
    'rule PART { LINETO(P) {} } rule P { VERTEX {x $X} }',
    'rule PART { sample(K,2) {} } rule K {}',
    'rule PART { LINETO(MISSING) {z 1} }',
    'rule PART { LINETO(P) {z 1} } rule P {VERTEX {} CLOSE CAP}',
    'rule PART { LINETO(P) {z 1} } rule P {} rule P {}',
    'selector PART depth\nrule PART {}',
  ]) {
    const src = `startshape S
param live float X = 0 [0,1]
rule S {}
rule ROOT shared { PART {} }
${helper}`;
    const result = compileGeometry(src);
    expect(result.diagnostics[0], helper).toMatchObject({
      code: 'IR-E006',
      message: expect.stringContaining('ROOT'),
    });
  }
});

it('[EVAL-R030] preserves seeded choices, transforms and command order in both traversal modes', () => {
  for (const mode of ['dfs', 'bfs']) {
    const run = (text: string) =>
      evaluate(scene(`evalmode ${mode}\n${text}`), { seed: 123, t: 0, rng: createMulberry32() });
    const result = run(grove);
    expect(result.ok).toBe(true);
    expect(result).toEqual(run(ordinary(grove)));
  }
});

it('[EVAL-R030] allows whole-instance pruning but diagnoses a pruned inner helper', () => {
  const src = `startshape S
minsize .1
rule S { ROOT {s .5} }
rule ROOT shared { 2*{x 1} PART {s .15} }
rule PART { BALL {} }`;
  expect(compileGeometry(src).diagnostics[0]?.code).toBe('EVAL-E012');
  expect(compileGeometry(src.replace('s .5', 's .05')).ok).toBe(true);
  expect(compileGeometry(src.replace('s .15', 's 1')).ok).toBe(true);
});

it('[GEO-R074] matches unmarked geometry across materials, scales and complete recompiles', () => {
  for (const src of [
    grove,
    grove.replace('z 52', 'z 0'),
    grove.replace(
      'rule EDGE { VERTEX {x -1 rx -90 ry 18 u -1} VERTEX {x 1 rx -90 ry -18 u 1} }',
      'rule EDGE {4*{rz 90} VERTEX {x .1} CLOSE}',
    ),
    `startshape S
material Gold {basecolor .9 .3 .1}
rule S { BLADE {material Gold} BLADE {x 3 H 3 s -1} BLADE {s 0} }
${blade}`,
  ]) {
    const a = compileGeometry(src);
    const b = compileGeometry(ordinary(src));
    expect(a.ok).toBe(true);
    if (!a.ok || !b.ok) throw Error('Expected both geometries');
    expect(a.geometry).toEqual(b.geometry);
  }
});

it('[EVAL-R030] [GEO-R074] retains independent moving placements without new uploads', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const src = `startshape S
duration 2
param live float X = 0 [-2,2]
rule S { BLADE {x $X} BLADE {x .4 ry 40} }
${blade}`;
  expect(view.compile(src)).toEqual({ ok: true, diagnostics: [] });
  const a = view.getGeometry();
  view.setLiveParams({ X: 1 });
  const b = view.getGeometry();
  expect(b.positions[0]).toBeCloseTo(Number(a.positions[0]) + 1);
  expect(a.positions.length).toBe(96);
  expect(b.positions.slice(48)).toEqual(a.positions.slice(48));
  expect(backend.state.uploads).toHaveLength(1);
  expect(view.exportGLB().length).toBeGreaterThan(0);
  view.dispose();
});

it('[GEO-R074] builds one template per definition for each compilation', () => {
  const create = vi.spyOn(shared, 'createSweepTemplate');
  expect(compileGeometry(ordinary(grove)).ok).toBe(true);
  expect(create).not.toHaveBeenCalled();
  for (let n = 1; n <= 2; n++) {
    expect(compileGeometry(grove).ok).toBe(true);
    expect(create).toHaveBeenCalledTimes(n);
  }
});

it('[IR-R042] [GEO-R074] follows default profiles through helpers and requires isolated caps', () => {
  const create = vi.spyOn(shared, 'createSweepTemplate');
  const src = `startshape S
linerule EDGE
rule S { BLADE {} }
rule BLADE shared { MOVETO {} LINETO {z 1} LINETO {z 2} NEWLINE {} }
rule EDGE { 4*{rz 90} VERTEX {x .1} FINISH {} }
rule FINISH { CLOSE CAP }`;
  const result = compileGeometry(src);
  expect(result.ok).toBe(true);
  expect(result.geometry).toEqual(compileGeometry(ordinary(src)).geometry);
  expect(create).not.toHaveBeenCalled();
  for (const broken of [
    src.replace('NEWLINE {}', ''),
    src.replace('MOVETO {}', ''),
    `${src.replace('LINETO {z 2}', 'LINETO(OTHER) {z 2}')} rule OTHER {}`,
    `${src} rule FINISH {}`,
  ]) {
    expect(compileGeometry(broken).diagnostics[0]?.code).toBe('IR-E006');
  }
});
it('[IR-R042] [EVAL-R030] respects builtin shadowing and the rigid boundary', () => {
  const src = `startshape S
rule S {BLADE {}}
rule BLADE shared {PART {}}
rule PART { BALL {} }`;
  expect(compileGeometry(src).ok).toBe(true);
  // Source reserves builtin names, but IR permits an exact rule to shadow HASH.
  const text = serializeDocument({ irVersion: 1, scene: scene(src) });
  expect(parseDocument(text.replaceAll('"PART"', '"HASH"')).ok).toBe(true);
  const liveRepeat = src
    .replace('rule S {', 'param live float X = 0 [0,1]\nrule S {')
    .replace('PART {}', '2*{x $X} PART {}');
  expect(compileGeometry(liveRepeat).diagnostics[0]?.code).toBe('PARAM-E005');
  expect(compileGeometry(src.replace('rule S {', 'rule S dynamic {')).diagnostics[0]?.code).toBe(
    'ANIM-E005',
  );
  expect(compileGeometry(`${src} rule PART {}`).diagnostics[0]?.code).toBe('IR-E006');
});
