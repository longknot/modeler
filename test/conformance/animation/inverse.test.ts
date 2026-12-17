import { expect, it } from 'vitest';
import { trackBounds } from '../../../src/animation/analysis.js';
import { createMulberry32 } from '../../../src/api/rng.js';
import { rootFrame } from '../../../src/evaluator/frame.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
import { error, ok, vertexPositions } from '../evaluator/helpers.js';
import { expectReference, posed, reference, scene } from './retained-helpers.js';

function run(source: string, t = 0) {
  return evaluate(scene(source), { seed: 0, t, rng: createMulberry32() });
}
function model(clauses: string, tracks: string) {
  return `startshape S\nrule S ${clauses} { VERTEX {} }\n${tracks}`;
}
const moves =
  'rule T fps 1 spline {FRAME(0){x 1 s 2 rz 20 R .2 u .1} FRAME(1){y 3 s 3 ry 90 rx 15 G .7 H .2}}';

it('[ANIM-R055] preserves inverse flags and clause spans through lowering and JSON', () => {
  const source = model('* ~T : ~T : T', moves);
  const ast = parse(source);
  if (!ast.ok) throw Error(JSON.stringify(ast.diagnostics));
  expect(ast.ast.statements[1]).toMatchObject({
    iterators: [
      { mode: 'iterate', inverse: true, name: 'T', span: { line: 2, column: 8 } },
      { mode: 'attach', inverse: true, name: 'T' },
      { mode: 'attach', name: 'T' },
    ],
  });
  const doc = { irVersion: 1 as const, scene: scene(source) };
  const json = serializeDocument(doc);
  expect(parseDocument(json).value).toEqual(doc);
  const clauses = doc.scene.rules[0]?.iterators;
  expect(clauses?.map((c) => c.inverse)).toEqual([true, true, undefined]);
  expect(parseDocument(json.replace(/"inverse":\s*true/, '"inverse":1')).diagnostics[0]?.code).toBe(
    'IR-E002',
  );
  for (const bad of ['rule S : ~~T {}', 'rule S * ~ {}']) {
    expect(parse(bad).diagnostics[0]).toMatchObject({ code: 'LANG-E014', span: { line: 1 } });
  }
  expect(parse('rule S { ~T {} }').ok).toBe(false);
});
it('[ANIM-R056] cancels translation, noncommuting rotation, scale and additive channels after interpolation', () => {
  for (const chain of [': T : ~T', ': ~T : T', '* T : ~T', '* ~T : T']) {
    for (const t of [0, 0.37, 1]) {
      const cmds = ok(run(model(chain, moves), t)).commands;
      expect(cmds).toHaveLength(chain.startsWith('*') ? 2 : 1);
      for (const cmd of cmds) {
        if (cmd.kind !== 'vertex') throw Error('missing vertex');
        const f = cmd.frame;
        expect(f.scale).toBeCloseTo(1, 12);
        expect(Math.abs(f.orientation[3])).toBeCloseTo(1, 12);
        expect(Math.hypot(...f.position, ...f.color, ...f.weight)).toBeLessThan(1e-12);
      }
    }
  }
});
it('[ANIM-R056] preserves index order, empty and missing frames in nested tracks', () => {
  const tracks =
    'rule T {FRAME {x 1} FRAME {x 2}} rule NEG * ~T {FRAME {}} rule SHORT {FRAME {y 2}} rule EMPTY {}';
  expect(vertexPositions(ok(run(model('* NEG : ~SHORT : ~EMPTY', tracks))))).toEqual([
    [-1, -2, 0],
    [-3, 0, 0],
  ]);
  expect(vertexPositions(ok(run(model('* ~EMPTY', tracks))))).toEqual([]);
  expect(error(run(model(': ~MISSING', ''))).code).toBe('EVAL-E006');
});
it('[ANIM-R057] rejects continuous zero crossings but only checks consumed indexed frames', () => {
  const tracks =
    'rule T {FRAME {s 2} FRAME {s -1}} rule ONE {FRAME {}} rule ZERO {FRAME {x 4} FRAME {s 0}}';
  for (const clause of [': ~T', ': ~ZERO', '* ~ZERO'])
    expect(error(run(model(clause, tracks))).code).toBe('ANIM-E007');
  expect(vertexPositions(ok(run(model('* ONE : ~ZERO', tracks))))).toEqual([[-4, 0, 0]]);
  expect(vertexPositions(ok(run(model('* ~T', tracks))))).toHaveLength(2);
  expect(vertexPositions(ok(run(model(': ~NEG', 'rule NEG {FRAME {x 4 s -2}}'))))).toEqual([
    [2, 0, 0],
  ]);
  expect(error(run(model(': ~T', 'rule T {FRAME {s 1e-200 s 1e-200}}'))).code).toBe('ANIM-E007');
});
it('[ANIM-R058] bounds reciprocal scale and inverse translations conservatively', () => {
  const bound = trackBounds({
    inverse: true,
    rate: 1,
    frames: [
      { ...rootFrame(), scale: -4, position: [3, 4, 0] },
      { ...rootFrame(), scale: -2 },
    ],
  });
  expect(bound).toMatchObject({ scaleMin: -0.5, scaleMax: -0.25, position: 2.5 });
});
it('[ANIM-R058] replays a rotating inverse offset between keys without uploading geometry again', () => {
  const source = `startshape S
duration 1
rule S : ~T {VERTEX {} VERTEX {x .1} VERTEX {y .1}}
rule T fps 1 {FRAME {x 2} FRAME {rz 90}}`;
  const v = vertexPositions(ok(run(source, 0.5)))[0];
  expect(v?.[0]).toBeCloseTo(-Math.SQRT2);
  expect(v?.[1]).toBeCloseTo(Math.SQRT2);
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source)).toEqual({ ok: true, diagnostics: [] });
  for (const t of [0.5, 1, 0.25, 0, 0.5]) {
    view.seek(t);
    const mesh = backend.state.uploads[0];
    const frame = backend.state.renders.at(-1);
    if (!mesh || !frame) throw Error('missing render');
    expectReference(posed(mesh, frame), reference(source, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
