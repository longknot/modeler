import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import {
  command,
  error,
  ok,
  rule,
  scene,
  scriptedRng,
  selector,
  shape,
  transform,
  vertexPositions,
} from './helpers.js';

describe('rule invocations', () => {
  it('[EVAL-R011] invokes a rule group with body transforms and depth + 1', () => {
    const model = scene([
      rule('START', 1, command('NEXT', shape(transform('x', 1)))),
      rule('NEXT', 1, transform('x', 2), command('VERTEX')),
    ]);
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [3, 0, 0],
    ]);
  });

  it('[EVAL-R011] expands a recursive rule group with the depth selector', () => {
    const model = scene(
      [rule('TREE', 2, transform('x', 1), command('TREE')), rule('TREE', 0, command('VERTEX'))],
      { selectors: [selector('TREE', 'depth')], settings: { startshape: 'TREE' } },
    );
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [3, 0, 0],
    ]);
  });

  it('[EVAL-R011] reports an unknown rule reference as EVAL-E006', () => {
    const model = scene([rule('START', 1, command('missing'))]);
    expect(error(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })).code).toBe('EVAL-E006');
  });

  it('[EVAL-R012] resolves rule references case-sensitively', () => {
    const model = scene([
      rule('START', 1, command('TREE'), command('tree')),
      rule('TREE', 1, transform('x', 1), command('VERTEX')),
      rule('tree', 1, transform('x', 2), command('VERTEX')),
    ]);
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
      [2, 0, 0],
    ]);
  });

  it('[EVAL-R012] is deterministic across runs', () => {
    const sceneDef = scene([
      rule('START', 1, command('PICK'), command('PICK')),
      rule('PICK', 1, transform('x', 1), command('VERTEX')),
      rule('PICK', 1, transform('x', 2), command('VERTEX')),
    ]);
    const first = ok(evaluate(sceneDef, { seed: 7, t: 0, rng: scriptedRng([0.1, 0.9]) }));
    const second = ok(evaluate(sceneDef, { seed: 7, t: 0, rng: scriptedRng([0.1, 0.9]) }));
    expect(second).toEqual(first);
  });
});
