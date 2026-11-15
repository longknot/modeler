import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { command, ok, rule, scene, scriptedRng, transform, vertexPositions } from './helpers.js';

const rules = [
  rule('START', 1, command('A'), command('B')),
  rule('A', 1, transform('x', 1), command('VERTEX'), command('C')),
  rule('B', 1, transform('x', 2), command('VERTEX')),
  rule('C', 1, transform('x', 3), command('VERTEX')),
];

describe('evaluator traversal', () => {
  it('[EVAL-R003] dfs expands children before later siblings', () => {
    const model = scene(rules, { settings: { evalmode: 'dfs' } });
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
      [4, 0, 0],
      [2, 0, 0],
    ]);
  });

  it('[EVAL-R003] bfs expands siblings before grandchildren', () => {
    const model = scene(rules, { settings: { evalmode: 'bfs' } });
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [4, 0, 0],
    ]);
  });

  it('[EVAL-R003] a null evalmode defaults to dfs', () => {
    const model = scene(rules, { settings: { evalmode: null } });
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
      [4, 0, 0],
      [2, 0, 0],
    ]);
  });
});
