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

describe('evaluator selectors', () => {
  it('[EVAL-R002] weight uses normalized cumulative weights and the injected rng', () => {
    const model = scene(
      [
        rule('W', 1, transform('x', 1), command('VERTEX')),
        rule('W', 3, transform('x', 10), command('VERTEX')),
      ],
      {
        selectors: [selector('W', 'weight')],
        settings: { startshape: 'W' },
      },
    );

    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
    ]);
    expect(
      vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0.2]) }))),
    ).toEqual([[1, 0, 0]]);
    expect(
      vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0.3]) }))),
    ).toEqual([[10, 0, 0]]);
  });

  it('[EVAL-R002] sequential advances in declaration order and wraps by wrapmode', () => {
    const model = scene(
      [
        rule('START', 1, command('S'), command('S'), command('S'), command('S')),
        rule('S', 1, transform('x', 1), command('VERTEX')),
        rule('S', 1, transform('x', 2), command('VERTEX')),
        rule('S', 1, transform('x', 3), command('VERTEX')),
      ],
      {
        selectors: [selector('S', 'sequential')],
        settings: { wrapmode: 'repeat' },
      },
    );

    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
      [1, 0, 0],
    ]);
  });

  it('[EVAL-R002] sequential clamp repeats the last rule and none stops expanding', () => {
    const make = (wrapmode: 'clamp' | 'none') =>
      scene(
        [
          rule('START', 1, command('S'), command('S'), command('S'), command('S')),
          rule('S', 1, transform('x', 1), command('VERTEX')),
          rule('S', 1, transform('x', 2), command('VERTEX')),
        ],
        { selectors: [selector('S', 'sequential')], settings: { wrapmode } },
      );

    expect(
      vertexPositions(ok(evaluate(make('clamp'), { seed: 1, t: 0, rng: scriptedRng([0]) }))),
    ).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [2, 0, 0],
      [2, 0, 0],
    ]);
    expect(
      vertexPositions(ok(evaluate(make('none'), { seed: 1, t: 0, rng: scriptedRng([0]) }))),
    ).toEqual([
      [1, 0, 0],
      [2, 0, 0],
    ]);
  });

  it('[EVAL-R002] a group without a selector uses weighted selection', () => {
    const model = scene(
      [
        rule('W', 1, transform('x', 1), command('VERTEX')),
        rule('W', 1, transform('x', 2), command('VERTEX')),
      ],
      { settings: { startshape: 'W' } },
    );

    expect(
      vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0.2]) }))),
    ).toEqual([[1, 0, 0]]);
  });

  it('[EVAL-R002] weighted selection uses a strict cumulative boundary', () => {
    const model = scene(
      [
        rule('W', 1, transform('x', 1), command('VERTEX')),
        rule('W', 1, transform('x', 2), command('VERTEX')),
      ],
      { selectors: [selector('W', 'weight')], settings: { startshape: 'W' } },
    );

    expect(
      vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0.5]) }))),
    ).toEqual([[2, 0, 0]]);
  });

  it('[EVAL-R002] depth selects the first rule whose weight meets the invocation depth', () => {
    const model = scene(
      [
        rule('D', 0, transform('x', 0), command('VERTEX'), command('D')),
        rule('D', 1, transform('x', 1), command('VERTEX'), command('D')),
        rule('D', 2, transform('x', 2), command('VERTEX')),
      ],
      { selectors: [selector('D', 'depth')], settings: { startshape: 'D' } },
    );

    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [0, 0, 0],
      [1, 0, 0],
      [3, 0, 0],
    ]);
  });

  it('[EVAL-R002] autohash increments a cell while hash does not', () => {
    const rules = [
      rule('H', 0, command('VERTEX')),
      rule('H', 1, transform('x', 5), command('VERTEX')),
    ];
    const body = shape(
      command('H', shape(transform('x', 0.000001))),
      command('H', shape(transform('x', 0.000002))),
    );
    const start = rule('START', 1, ...body.items);

    const autohash = scene([start, ...rules], {
      selectors: [selector('H', 'autohash')],
    });
    const hashed = scene([start, ...rules], {
      selectors: [selector('H', 'hash')],
    });

    const autoPositions = vertexPositions(
      ok(evaluate(autohash, { seed: 1, t: 0, rng: scriptedRng([0]) })),
    );
    expect(autoPositions[0]?.[0]).toBeCloseTo(0.000001);
    expect(autoPositions[1]?.[0]).toBeCloseTo(5.000002);

    const hashPositions = vertexPositions(
      ok(evaluate(hashed, { seed: 1, t: 0, rng: scriptedRng([0]) })),
    );
    expect(hashPositions[0]?.[0]).toBeCloseTo(0.000001);
    expect(hashPositions[1]?.[0]).toBeCloseTo(0.000002);
  });

  it('[EVAL-R007] zero total weight is EVAL-E004', () => {
    const model = scene([rule('W', 0, command('VERTEX')), rule('W', 0, command('VERTEX'))], {
      selectors: [selector('W', 'weight')],
      settings: { startshape: 'W' },
    });

    expect(error(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0.5]) })).code).toBe(
      'EVAL-E004',
    );
  });
});
