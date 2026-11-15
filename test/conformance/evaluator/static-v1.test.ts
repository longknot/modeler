import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { command, ok, rule, scene, scriptedRng, selector } from './helpers.js';

describe('evaluator v1 static behavior', () => {
  it('[EVAL-R006] t and duration do not change the command stream', () => {
    const model = scene([rule('W', 1, command('VERTEX')), rule('W', 1, command('VERTEX'))], {
      selectors: [selector('W', 'weight')],
      settings: { startshape: 'W', duration: 60 },
    });

    const atZero = ok(evaluate(model, { seed: 3, t: 0, rng: scriptedRng([0.4]) }));
    const atLater = ok(evaluate(model, { seed: 3, t: 999, rng: scriptedRng([0.4]) }));
    expect(atLater).toEqual(atZero);
  });
});
