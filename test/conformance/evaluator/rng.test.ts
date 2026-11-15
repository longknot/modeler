import { describe, expect, it, vi } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { command, error, ok, rule, scene, scriptedRng, selector } from './helpers.js';

const model = (): ReturnType<typeof scene> =>
  scene([rule('W', 1, command('VERTEX')), rule('W', 1, command('VERTEX'))], {
    selectors: [selector('W', 'weight')],
    settings: { startshape: 'W' },
  });

describe('evaluator rng injection', () => {
  it('[EVAL-R004] resets the injected rng with the seed and never uses Math.random', () => {
    const rng = scriptedRng([0.5]);
    const random = vi.spyOn(Math, 'random');

    ok(evaluate(model(), { seed: 42, t: 0, rng }));

    expect(rng.resets).toEqual([42]);
    expect(rng.calls.length).toBeGreaterThan(0);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });

  it('[EVAL-R004] accepts a class-based Rng implementation', () => {
    class ClassRng {
      reset(_seed: number): void {}
      next(): number {
        return 0;
      }
    }

    expect(ok(evaluate(model(), { seed: 1, t: 0, rng: new ClassRng() })).commands).toHaveLength(1);
  });

  it('[EVAL-R004] rejects an rng value outside [0, 1)', () => {
    expect(error(evaluate(model(), { seed: 1, t: 0, rng: scriptedRng([1]) })).code).toBe(
      'EVAL-E005',
    );
  });
});
