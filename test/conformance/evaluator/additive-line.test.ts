import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
function endpoints(body: string, extra = '') {
  const source = `startshape M\nrule M {${body}}\nrule STEP {ALINETO {x 1}}\n${extra}`;
  const p = parse(source);
  if (!p.ok) throw Error('parse');
  const d = lowerProgram(p.ast, source);
  if (!d.ok) throw Error('lower');
  const r = evaluate(d.document.scene, { seed: 0, t: 0, rng: createMulberry32() });
  if (!r.ok) throw Error('eval');
  return r.stream.commands.flatMap((c) =>
    c.kind === 'segment' ? [[c.from.position, c.to.position]] : [],
  );
}
it('[EVAL-R025] accumulates endpoints across calls with local frames and resets', () => {
  expect(endpoints('STEP STEP STEP')).toEqual([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [1, 0, 0],
      [2, 0, 0],
    ],
    [
      [2, 0, 0],
      [3, 0, 0],
    ],
  ]);
  expect(endpoints('STEP NEWLINE STEP RESET STEP')).toEqual([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
  ]);
  expect(endpoints('MOVETO {x 3} STEP')).toEqual([
    [
      [3, 0, 0],
      [7, 0, 0],
    ],
  ]);
});

it('[EVAL-R025] local target advancement and iterator displacements stay distinct', () => {
  expect(endpoints('ALINETO {x 1} ALINETO {x 1}')).toEqual([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [1, 0, 0],
      [3, 0, 0],
    ],
  ]);
  expect(endpoints('3*{} STEP')).toEqual([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [1, 0, 0],
      [2, 0, 0],
    ],
    [
      [2, 0, 0],
      [3, 0, 0],
    ],
  ]);
});

it('[EVAL-R025] synchronized iterator calls share the accumulated endpoint', () => {
  expect(endpoints('RING', 'rule RING * TRACK {STEP} rule TRACK {3*{} FRAME {}}')).toEqual([
    [
      [0, 0, 0],
      [1, 0, 0],
    ],
    [
      [1, 0, 0],
      [2, 0, 0],
    ],
    [
      [2, 0, 0],
      [3, 0, 0],
    ],
  ]);
});
