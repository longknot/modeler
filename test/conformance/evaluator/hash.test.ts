import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import {
  command,
  ok,
  rule,
  scene,
  scriptedRng,
  selector,
  shape,
  transform,
  vertexPositions,
} from './helpers.js';

const rules = [
  rule(
    'START',
    1,
    command('H', shape(transform('x', 0.000001))),
    command('H', shape(transform('x', 0.000002))),
  ),
  rule('H', 0, command('VERTEX')),
  rule('H', 1, transform('x', 5), command('VERTEX')),
];

describe('evaluator spatial hash', () => {
  it('[EVAL-R007] quantizes positions to 1e-5 cells before lookup', () => {
    const sameCell = scene(rules, { selectors: [selector('H', 'autohash')] });
    const positions = vertexPositions(
      ok(evaluate(sameCell, { seed: 1, t: 0, rng: scriptedRng([0]) })),
    );

    expect(positions[0]?.[0]).toBeCloseTo(0.000001);
    expect(positions[1]?.[0]).toBeCloseTo(5.000002);
  });

  it('[EVAL-R007] different cells have independent autohash counters', () => {
    const model = scene(
      [
        rule(
          'START',
          1,
          command('H', shape(transform('x', 0.000001))),
          command('H', shape(transform('x', 0.00002))),
        ),
        rule('H', 0, command('VERTEX')),
        rule('H', 1, transform('x', 5), command('VERTEX')),
      ],
      { selectors: [selector('H', 'autohash')] },
    );

    const positions = vertexPositions(
      ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })),
    );
    expect(positions[0]?.[0]).toBeCloseTo(0.000001);
    expect(positions[1]?.[0]).toBeCloseTo(0.00002);
  });
});
