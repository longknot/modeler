import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { command, ok, rule, scene, scriptedRng } from './helpers.js';

describe('evaluator params', () => {
  it('[EVAL-R008] accepts an opaque params map and ignores parameter metadata', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      settings: { startshape: 'START' },
    });

    const withoutParams = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    const withParams = ok(
      evaluate(model, {
        seed: 1,
        t: 0,
        rng: scriptedRng([0]),
        params: { protons: 2, enabled: true, label: 'x' },
      }),
    );

    expect(withParams).toEqual(withoutParams);
  });
});
