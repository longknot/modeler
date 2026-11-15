import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { command, error, ok, rule, scene, scriptedRng } from './helpers.js';

describe('evaluator limits', () => {
  it('[EVAL-R005] depth overflow is EVAL-E003 naming the rule', () => {
    const model = scene([rule('R', 1, command('VERTEX'), command('R'))], {
      settings: { startshape: 'R' },
    });

    const result = evaluate(model, {
      seed: 1,
      t: 0,
      rng: scriptedRng([0]),
      limits: { depth: 2, stack: 100 },
    });

    const diagnostic = error(result);
    expect(diagnostic.code).toBe('EVAL-E003');
    expect(diagnostic.rule).toBe('R');
  });

  it('[EVAL-R005] stack overflow is EVAL-E003 naming the rule', () => {
    const model = scene(
      [rule('START', 1, command('A'), command('B')), rule('A', 1), rule('B', 1)],
      { settings: { startshape: 'START', evalmode: 'bfs' } },
    );

    const result = evaluate(model, {
      seed: 1,
      t: 0,
      rng: scriptedRng([0]),
      limits: { depth: 100, stack: 1 },
    });

    const diagnostic = error(result);
    expect(diagnostic.code).toBe('EVAL-E003');
    expect(diagnostic.rule).toBe('A');
  });

  it('[EVAL-R005] the default depth limit is reachable without host stack overflow', () => {
    const model = scene([rule('R', 1, command('VERTEX'), command('R'))], {
      settings: { startshape: 'R' },
    });

    const diagnostic = error(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(diagnostic.code).toBe('EVAL-E003');
    expect(diagnostic.rule).toBe('R');
  });

  it('[EVAL-R005] evaluation succeeds within the configured limits', () => {
    const model = scene([rule('START', 1, command('A')), rule('A', 1, command('VERTEX'))], {
      settings: { startshape: 'START' },
    });

    const stream = ok(
      evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]), limits: { depth: 1, stack: 10 } }),
    );
    expect(stream.commands).toHaveLength(1);
  });
});
