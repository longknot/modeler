import { describe, expect, it } from 'vitest';

import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { Rule, SceneDef, Settings, ShapeItem } from '../../../src/ir/index.js';
import {
  command,
  ok,
  rule,
  scene,
  shape,
  transform,
  vertexPositions,
} from '../evaluator/helpers.js';

function track(name: string, fps: number | null, ...items: ShapeItem[]): Rule {
  return { kind: 'rule', name, weight: 1, iterators: [], fps, body: shape(...items) };
}

function attach(name: string, ...items: ShapeItem[]): Rule {
  return {
    kind: 'rule',
    name: 'S',
    weight: 1,
    iterators: [{ name, mode: 'attach' }],
    fps: null,
    body: shape(...items),
  };
}

function iterate(name: string, ...items: ShapeItem[]): Rule {
  return {
    kind: 'rule',
    name: 'S',
    weight: 1,
    iterators: [{ name, mode: 'iterate' }],
    fps: null,
    body: shape(...items),
  };
}

function run(rules: readonly Rule[], t: number, settings: Partial<Settings> = {}) {
  const model: SceneDef = scene(rules, { settings: { startshape: 'S', ...settings } });
  return ok(evaluate(model, { seed: 0, t, rng: createMulberry32() }));
}

describe('animation tracks', () => {
  it('[ANIM-R006] uses the per-track constant rate', () => {
    const path = track(
      'PATH',
      30,
      command('FRAME', shape(transform('x', 1))),
      command('FRAME', shape(transform('x', 1))),
      command('FRAME', shape(transform('x', 1))),
    );
    const rules = [attach('PATH', command('VERTEX')), path];

    expect(vertexPositions(run(rules, 0, { fps: 5 }))).toEqual([[1, 0, 0]]);
    expect(vertexPositions(run(rules, 1 / 30, { fps: 5 }))).toEqual([[2, 0, 0]]);
    expect(vertexPositions(run(rules, 1 / 60, { fps: 5 }))).toEqual([[1.5, 0, 0]]);
  });

  it('[ANIM-R007] interpolates and clamps track samples', () => {
    const path = track(
      'PATH',
      10,
      command('FRAME', shape(transform('x', 1))),
      command('FRAME', shape(transform('x', 1))),
    );
    const rules = [attach('PATH', command('VERTEX')), path];

    expect(vertexPositions(run(rules, -1))).toEqual([[1, 0, 0]]);
    expect(vertexPositions(run(rules, 0.05))).toEqual([[1.5, 0, 0]]);
    expect(vertexPositions(run(rules, 10))).toEqual([[2, 0, 0]]);
  });

  it('[ANIM-R007] interpolates orientation, scale, color, and weight', () => {
    const path = track(
      'PATH',
      10,
      command('FRAME'),
      command(
        'FRAME',
        shape(
          transform('s', 2),
          transform('R', 1),
          transform('G', 1),
          transform('B', 1),
          transform('A', 1),
          transform('u', 1),
          transform('v', 1),
          transform('H', 1),
          transform('L', 1),
          transform('ry', Math.PI / 2),
        ),
      ),
    );
    const stream = run([attach('PATH', command('VERTEX')), path], 0.05);
    const vertex = stream.commands[0];
    if (vertex?.kind !== 'vertex') throw new Error('expected vertex');
    expect(vertex.frame.scale).toBeCloseTo(1.5);
    expect(vertex.frame.color.map((value) => Number(value.toFixed(4)))).toEqual([
      0.5, 0.5, 0.5, 0.5,
    ]);
    expect(vertex.frame.weight.map((value) => Number(value.toFixed(4)))).toEqual([
      0.5, 0.5, 0.5, 0.5,
    ]);
    expect(vertex.frame.orientation[1]).toBeCloseTo(Math.sin(Math.PI / 8));
    expect(vertex.frame.orientation[3]).toBeCloseTo(Math.cos(Math.PI / 8));
  });

  it('[ANIM-R008] caps track generation at maxiter', () => {
    const recursive = track('T', 10, command('FRAME', shape(transform('x', 1))), command('T'));
    const rules = [iterate('T', command('VERTEX')), recursive];
    expect(vertexPositions(run(rules, 0, { maxiter: 3 }))).toEqual([
      [1, 0, 0],
      [2, 0, 0],
      [3, 0, 0],
    ]);
  });

  it('[ANIM-R009] FRAME captures and leaves the transformed frame current', () => {
    const model = scene(
      [rule('S', 1, command('FRAME', shape(transform('x', 1))), command('VERTEX'))],
      { settings: { startshape: 'S' } },
    );
    const result = ok(evaluate(model, { seed: 0, t: 0, rng: createMulberry32() }));
    expect(vertexPositions(result)).toEqual([[1, 0, 0]]);
  });
});
