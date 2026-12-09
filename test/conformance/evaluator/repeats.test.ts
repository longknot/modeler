import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { ShapeItem } from '../../../src/ir/index.js';
import { command, ok, rule, scene, shape, transform, vertexPositions } from './helpers.js';

function repeat(
  iterations: number,
  total: number,
  includeZero: boolean,
  transforms: readonly ShapeItem[],
  body: ShapeItem,
) {
  return {
    kind: 'repeat' as const,
    iterations,
    total,
    includeZero,
    transforms: transforms.filter((entry) => entry.kind === 'transform'),
    body: shape(body),
  };
}

function run(items: ShapeItem[], settings = {}) {
  const model = scene([rule('START', 1, ...items)], {
    settings: { startshape: 'START', ...settings },
  });
  return ok(evaluate(model, { seed: 0, t: 0, rng: createMulberry32() }));
}

describe('repeat expressions', () => {
  it('[EVAL-R013] applies divisor-scaled transforms and preserves frame state', () => {
    const stream = run([repeat(2, 2, false, [transform('x', 1)], command('VERTEX'))]);
    expect(vertexPositions(stream)).toEqual([
      [0.5, 0, 0],
      [1, 0, 0],
    ]);
  });

  it('[EVAL-R013] includes a zero pass for brackets and supports zero iterations', () => {
    const stream = run([
      repeat(2, 2, true, [transform('x', 1)], command('VERTEX')),
      repeat(0, 1, true, [], command('VERTEX')),
    ]);
    expect(vertexPositions(stream).map((position) => position[0])).toEqual([0, 0.5, 1, 1]);
  });

  it('[EVAL-R013] scales repeated transforms with the exponent rule for scale', () => {
    const stream = run([repeat(2, 2, false, [transform('s', 4)], command('VERTEX'))]);
    const scales = stream.commands.map((entry) =>
      entry.kind === 'vertex' ? entry.frame.scale : null,
    );
    expect(scales).toEqual([2, 4]);
  });

  it('[EVAL-R013] rejects repeat counts above maxiter', () => {
    const model = scene([rule('START', 1, repeat(5, 1, false, [], command('VERTEX')))], {
      settings: { startshape: 'START', maxiter: 4 },
    });
    const result = evaluate(model, { seed: 0, t: 0, rng: createMulberry32() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E011');
  });
});
