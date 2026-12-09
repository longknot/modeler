import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { Rule, SceneDef, Settings, ShapeItem } from '../../../src/ir/index.js';
import { command, ok, scene, shape, transform, vertexPositions } from './helpers.js';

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

function track(name: string, fps: number | null, ...items: ShapeItem[]): Rule {
  return { kind: 'rule', name, weight: 1, iterators: [], fps, body: shape(...items) };
}

function run(rules: readonly Rule[], t: number, settings: Partial<Settings> = {}) {
  const model: SceneDef = scene(rules, {
    settings: { startshape: rules[0]?.name ?? 'S', ...settings },
  });
  return ok(evaluate(model, { seed: 0, t, rng: createMulberry32() }));
}

describe('rule iterator clauses', () => {
  it('[EVAL-R014] iterates an attached track and composes multiple clauses', () => {
    const path = track('PATH', 10, repeat(2, 2, false, [transform('x', 1)], command('FRAME')));
    const spin = track('SPIN', 10, repeat(2, 2, false, [transform('y', 1)], command('FRAME')));
    const start: Rule = {
      kind: 'rule',
      name: 'S',
      weight: 1,
      iterators: [
        { name: 'PATH', mode: 'iterate' },
        { name: 'SPIN', mode: 'attach' },
      ],
      fps: null,
      body: shape(command('VERTEX')),
    };

    const positions = vertexPositions(run([start, path, spin], 0));
    expect(positions).toEqual([
      [0.5, 0.5, 0],
      [1, 1, 0],
    ]);
  });

  it('[EVAL-R014] attaches a track at t outside an iterate clause', () => {
    const path = track('PATH', 10, repeat(2, 2, false, [transform('x', 1)], command('FRAME')));
    const start: Rule = {
      kind: 'rule',
      name: 'S',
      weight: 1,
      iterators: [{ name: 'PATH', mode: 'attach' }],
      fps: null,
      body: shape(command('VERTEX')),
    };

    expect(vertexPositions(run([start, path], 0))).toEqual([[0.5, 0, 0]]);
    expect(vertexPositions(run([start, path], 0.05))).toEqual([[0.75, 0, 0]]);
  });

  it('[EVAL-R014] reports unknown track rules', () => {
    const model = scene(
      [
        {
          kind: 'rule',
          name: 'S',
          weight: 1,
          iterators: [{ name: 'MISSING', mode: 'attach' }],
          fps: null,
          body: shape(command('VERTEX')),
        },
      ],
      { settings: { startshape: 'S' } },
    );
    const result = evaluate(model, { seed: 0, t: 0, rng: createMulberry32() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E006');
  });
});
