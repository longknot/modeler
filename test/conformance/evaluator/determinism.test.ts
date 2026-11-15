import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import {
  command,
  ok,
  rule,
  scene,
  scriptedRng,
  selector,
  transform,
  vertexPositions,
} from './helpers.js';

describe('evaluator determinism', () => {
  it('[EVAL-R001] produces identical streams for repeated calls with the same rng', () => {
    const model = scene(
      [
        rule('START', 1, command('A'), command('B'), command('A')),
        rule('A', 1, transform('x', 1), command('VERTEX')),
        rule('B', 2, transform('x', 2), command('VERTEX')),
      ],
      { selectors: [selector('A', 'weight'), selector('B', 'weight')] },
    );
    const rng = scriptedRng([0.1, 0.8, 0.2, 0.9]);

    const first = ok(evaluate(model, { seed: 7, t: 0, rng }));
    const second = ok(evaluate(model, { seed: 7, t: 0, rng }));

    expect(second).toEqual(first);
    expect(vertexPositions(second)).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [1, 0, 0],
    ]);
  });

  it('[EVAL-R001] resets sequential cursors between calls', () => {
    const model = scene(
      [
        rule('START', 1, command('S'), command('S'), command('S')),
        rule('S', 1, transform('x', 1), command('VERTEX')),
        rule('S', 1, transform('x', 2), command('VERTEX')),
      ],
      { selectors: [selector('S', 'sequential')] },
    );

    const first = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    const second = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(vertexPositions(second)).toEqual(vertexPositions(first));
  });

  it('[EVAL-R001] resets the spatial hash table between calls', () => {
    const model = scene(
      [
        rule('START', 1, command('H', { kind: 'shape', items: [transform('x', 1)] })),
        rule('H', 0, command('VERTEX')),
        rule('H', 1, transform('x', 5), command('VERTEX')),
      ],
      { selectors: [selector('H', 'autohash')] },
    );

    const first = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    const second = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(vertexPositions(second)).toEqual(vertexPositions(first));
  });
});
