import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import type { EvalOptions } from '../../../src/evaluator/index.js';
import type { SceneDef } from '../../../src/ir/index.js';
import { command, error, rule, scene, scriptedRng, selector } from './helpers.js';

const rng = () => scriptedRng([0.5]);

describe('evaluator diagnostics', () => {
  it('[EVAL-R010] missing startshape is EVAL-E001', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      settings: { startshape: null },
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E001');
  });

  it('[EVAL-R010] unknown startshape is EVAL-E001', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      settings: { startshape: 'MISSING' },
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E001');
  });

  it('[EVAL-R010] unknown selector strategy is EVAL-E002', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      selectors: [selector('START', 'bogus')],
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E002');
  });

  it('[EVAL-R010] negative rule weight is EVAL-E005', () => {
    const model = scene([rule('W', -1, command('VERTEX'))], {
      selectors: [selector('W', 'weight')],
      settings: { startshape: 'W' },
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E005');
  });

  it('[EVAL-R010] non-finite rule weight is EVAL-E005', () => {
    const model = scene([rule('W', Number.NaN, command('VERTEX'))], {
      selectors: [selector('W', 'weight')],
      settings: { startshape: 'W' },
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E005');
  });

  it('[EVAL-R010] structurally invalid input returns EVAL-E008 instead of throwing', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      settings: { startshape: 'START' },
    });
    const options = { seed: 1, t: 0, rng: rng() };

    const cases = [
      () => evaluate(null as unknown as SceneDef, options),
      () => evaluate(model, null as unknown as EvalOptions),
      () => evaluate(model, { ...options, rng: undefined } as unknown as EvalOptions),
    ];

    for (const run of cases) {
      let result: ReturnType<typeof evaluate> | undefined;
      expect(() => {
        result = run();
      }).not.toThrow();
      expect(result?.ok).toBe(false);
      if (result !== undefined && !result.ok) {
        expect(result.diagnostics[0]?.code).toBe('EVAL-E008');
      }
    }
  });

  it('[EVAL-R010] missing or invalid options fields are EVAL-E008', () => {
    const model = scene([rule('START', 1, command('VERTEX'))], {
      settings: { startshape: 'START' },
    });
    const options = { seed: 1, t: 0, rng: rng() };

    const cases = [
      evaluate(model, { t: 0, rng: rng() } as unknown as EvalOptions),
      evaluate(model, { seed: 1, rng: rng() } as unknown as EvalOptions),
      evaluate(model, { ...options, seed: '1' } as unknown as EvalOptions),
      evaluate(model, { ...options, t: '0' } as unknown as EvalOptions),
      evaluate(model, { ...options, params: 42 } as unknown as EvalOptions),
      evaluate(model, { ...options, limits: { depth: Number.NaN } } as unknown as EvalOptions),
    ];

    for (const result of cases) {
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E008');
    }
  });

  it('[EVAL-R010] invalid evalmode or wrapmode is EVAL-E008', () => {
    const badMode = scene([rule('START', 1, command('VERTEX'))], {
      settings: { evalmode: 'nope' as never },
    });
    const badWrap = scene([rule('START', 1, command('VERTEX'))], {
      settings: { wrapmode: 'nope' as never },
    });

    expect(error(evaluate(badMode, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E008');
    expect(error(evaluate(badWrap, { seed: 1, t: 0, rng: rng() })).code).toBe('EVAL-E008');
  });

  it('[EVAL-R010] unknown command is EVAL-E006 without throwing', () => {
    const model = scene([rule('START', 1, command('NOT_A_COMMAND'))], {
      settings: { startshape: 'START' },
    });

    let result: ReturnType<typeof evaluate> | undefined;
    expect(() => {
      result = evaluate(model, { seed: 1, t: 0, rng: rng() });
    }).not.toThrow();
    expect(result?.ok).toBe(false);
    if (result !== undefined && !result.ok) {
      expect(result.diagnostics[0]?.code).toBe('EVAL-E006');
    }
  });
});
