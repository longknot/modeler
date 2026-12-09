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

function start(trackName: string, mode: 'attach' | 'iterate', ...items: ShapeItem[]): Rule {
  return {
    kind: 'rule',
    name: 'S',
    weight: 1,
    iterators: [{ name: trackName, mode }],
    fps: null,
    body: shape(...items),
  };
}

function run(rules: readonly Rule[], t: number, settings: Partial<Settings> = {}) {
  const model: SceneDef = scene(rules, { settings: { startshape: 'S', ...settings } });
  return ok(evaluate(model, { seed: 0, t, rng: createMulberry32() }));
}

describe('keyframe tracks', () => {
  it('[EVAL-R015] uses the rule fps and interpolates between keyframes', () => {
    const path = track('PATH', 10, repeat(2, 2, false, [transform('x', 1)], command('FRAME')));
    const rules = [start('PATH', 'attach', command('VERTEX')), path];

    expect(vertexPositions(run(rules, 0, { fps: 100 }))).toEqual([[0.5, 0, 0]]);
    expect(vertexPositions(run(rules, 0.05, { fps: 100 }))).toEqual([[0.75, 0, 0]]);
    expect(vertexPositions(run(rules, 1, { fps: 100 }))).toEqual([[1, 0, 0]]);
  });

  it('[EVAL-R015] clamps before the first frame and treats an empty track as no transform', () => {
    const path = track('PATH', 10, repeat(1, 1, false, [transform('x', 1)], command('FRAME')));
    const empty = track('EMPTY', 10, command('VERTEX'));
    expect(vertexPositions(run([start('PATH', 'attach', command('VERTEX')), path], -1))).toEqual([
      [1, 0, 0],
    ]);
    expect(vertexPositions(run([start('EMPTY', 'attach', command('VERTEX')), empty], 0))).toEqual([
      [0, 0, 0],
    ]);
  });

  it('[EVAL-R015] caps generated frames at maxiter', () => {
    const recursive = track('T', 10, command('FRAME', shape(transform('x', 1))), command('T'));
    const rules = [start('T', 'iterate', command('VERTEX')), recursive];
    expect(vertexPositions(run(rules, 0, { maxiter: 3 }))).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
    ]);
  });

  it('[EVAL-R015] processes iterator clauses and nested tracks while collecting', () => {
    const unit = track('UNIT', 10, command('FRAME', shape(transform('y', 1))));
    const nested: Rule = {
      kind: 'rule',
      name: 'NESTED',
      weight: 1,
      iterators: [{ name: 'UNIT', mode: 'attach' }],
      fps: 10,
      body: shape(command('FRAME', shape(transform('x', 1)))),
    };
    const rules = [start('NESTED', 'attach', command('VERTEX')), unit, nested];
    expect(vertexPositions(run(rules, 0))).toEqual([[1, 1, 0]]);
  });

  it('[EVAL-R015] expands iterate clauses while collecting a track', () => {
    const unit = track('UNIT', 10, repeat(2, 2, false, [transform('y', 1)], command('FRAME')));
    const nested: Rule = {
      kind: 'rule',
      name: 'NESTED',
      weight: 1,
      iterators: [{ name: 'UNIT', mode: 'iterate' }],
      fps: 10,
      body: shape(command('FRAME', shape(transform('x', 1)))),
    };
    const rules = [start('NESTED', 'attach', command('VERTEX')), unit, nested];
    expect(vertexPositions(run(rules, 0))).toEqual([[1, 0.5, 0]]);
    expect(vertexPositions(run(rules, 0.1))).toEqual([[1, 1, 0]]);
  });

  it('[EVAL-R015] applies iterator clauses to rule invocations inside tracks', () => {
    const unit = track('UNIT', 10, command('FRAME', shape(transform('y', 1))));
    const child: Rule = {
      kind: 'rule',
      name: 'CHILD',
      weight: 1,
      iterators: [{ name: 'UNIT', mode: 'attach' }],
      fps: 10,
      body: shape(command('FRAME', shape(transform('x', 1)))),
    };
    const parent = track('PARENT', 10, command('CHILD'));
    const rules = [start('PARENT', 'attach', command('VERTEX')), unit, child, parent];
    expect(vertexPositions(run(rules, 0))).toEqual([[1, 1, 0]]);
  });

  it('[EVAL-R015] ignores non-FRAME drawables during track collection', () => {
    const path = track('PATH', 10, command('MOVETO', shape(transform('x', 1))), command('FRAME'));
    const rules = [start('PATH', 'attach', command('VERTEX')), path];
    expect(vertexPositions(run(rules, 0))).toEqual([[0, 0, 0]]);
  });

  it('[EVAL-R015] rejects runaway track recursion', () => {
    const recursive = track('T', 10, command('T'));
    const model: SceneDef = scene([start('T', 'iterate', command('VERTEX')), recursive], {
      settings: { startshape: 'S' },
    });
    const result = evaluate(model, { seed: 0, t: 0, rng: createMulberry32() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E003');
  });

  it('[EVAL-R015] rejects recursive track cycles', () => {
    const a: Rule = {
      kind: 'rule',
      name: 'A',
      weight: 1,
      iterators: [{ name: 'B', mode: 'attach' }],
      fps: 10,
      body: shape(command('VERTEX')),
    };
    const b: Rule = {
      kind: 'rule',
      name: 'B',
      weight: 1,
      iterators: [{ name: 'A', mode: 'attach' }],
      fps: 10,
      body: shape(command('VERTEX')),
    };
    const model: SceneDef = scene([start('A', 'attach', command('VERTEX')), a, b], {
      settings: { startshape: 'S' },
    });
    const result = evaluate(model, { seed: 0, t: 0, rng: createMulberry32() });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('EVAL-E003');
  });
});
