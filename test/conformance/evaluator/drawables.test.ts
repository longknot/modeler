import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import {
  command,
  error,
  ok,
  rule,
  scene,
  scriptedRng,
  segmentPositions,
  selector,
  transform,
  vertexPositions,
} from './helpers.js';

function run(...items: Parameters<typeof rule>[2][]) {
  const model = scene([rule('START', 1, ...items)], { settings: { startshape: 'START' } });
  return ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
}

describe('evaluator drawables', () => {
  it('[EVAL-R009] VERTEX emits a vertex without moving the pen', () => {
    const stream = run(transform('x', 1), command('VERTEX'), command('VERTEX'));
    expect(vertexPositions(stream)).toEqual([
      [1, 0, 0],
      [1, 0, 0],
    ]);
    expect(segmentPositions(stream)).toEqual([]);
  });

  it('[EVAL-R009] LINETO emits a segment and advances the pen', () => {
    const stream = run(
      command('LINETO', { kind: 'shape', items: [transform('x', 2)] }),
      command('VERTEX'),
    );
    expect(segmentPositions(stream)).toEqual([
      [
        [0, 0, 0],
        [2, 0, 0],
      ],
    ]);
    expect(vertexPositions(stream)).toEqual([[2, 0, 0]]);
  });

  it('[EVAL-R009] all segment aliases emit segments tagged with their command', () => {
    for (const name of ['LINETO', 'SLINETO', 'BLENDTO', 'ALINETO', 'AMOVETO']) {
      const stream = run(
        command(name, { kind: 'shape', items: [transform('x', 2)] }),
        command('VERTEX'),
      );
      expect(segmentPositions(stream)).toEqual([
        [
          [0, 0, 0],
          [2, 0, 0],
        ],
      ]);
      const segment = stream.commands.find((entry) => entry.kind === 'segment');
      expect(segment?.kind === 'segment' ? segment.command : undefined).toBe(name);
    }
  });

  it('[EVAL-R009] a body-less segment is emitted as zero-length', () => {
    const stream = run(command('LINETO'));
    expect(segmentPositions(stream)).toEqual([
      [
        [0, 0, 0],
        [0, 0, 0],
      ],
    ]);
  });

  it('[EVAL-R009] MOVETO and FRAME move without emitting', () => {
    const stream = run(
      command('MOVETO', { kind: 'shape', items: [transform('x', 3)] }),
      command('FRAME', { kind: 'shape', items: [transform('x', 4)] }),
      command('VERTEX'),
    );
    expect(stream.commands).toHaveLength(1);
    expect(vertexPositions(stream)).toEqual([[7, 0, 0]]);
  });

  it('[EVAL-R009] PUSH and POP restore the saved frame', () => {
    const stream = run(
      transform('x', 1),
      command('PUSH'),
      transform('x', 2),
      command('POP'),
      command('VERTEX'),
    );
    expect(vertexPositions(stream)).toEqual([[1, 0, 0]]);
  });

  it('[EVAL-R009] RESET restores the root frame and clears the stack', () => {
    const model = scene(
      [
        rule(
          'START',
          1,
          command('PUSH'),
          transform('x', 5),
          command('RESET'),
          command('VERTEX'),
          command('POP'),
        ),
      ],
      { settings: { startshape: 'START' } },
    );
    const result = evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) });
    expect(error(result).code).toBe('EVAL-E007');
    expect(model.rules[0]?.body.items).toHaveLength(5);
  });

  it('[EVAL-R009] no-op commands emit nothing', () => {
    const stream = run(
      command('NEWLINE'),
      command('FACENORMALS'),
      command('WORLDTRANSFORM'),
      command('SQRDIR'),
      command('DEBUG'),
    );
    expect(stream.commands).toEqual([]);
  });

  it('[EVAL-R009] lowercase segment aliases tag the uppercase command', () => {
    const stream = run(
      command('blendto', { kind: 'shape', items: [transform('x', 2)] }),
      command('vertex'),
    );
    const segment = stream.commands.find((entry) => entry.kind === 'segment');
    expect(segment?.kind === 'segment' ? segment.command : undefined).toBe('BLENDTO');
  });

  it('[EVAL-R009] drawable names are case-insensitive while rule names are not', () => {
    const lower = run(command('vertex'));
    expect(vertexPositions(lower)).toEqual([[0, 0, 0]]);

    const model = scene([rule('start', 1, command('VERTEX'))], {
      settings: { startshape: 'start' },
    });
    expect(vertexPositions(ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })))).toEqual([
      [0, 0, 0],
    ]);

    const wrongCase = scene(
      [rule('START', 1, command('LOWER')), rule('lower', 1, command('VERTEX'))],
      { settings: { startshape: 'START' } },
    );
    expect(error(evaluate(wrongCase, { seed: 1, t: 0, rng: scriptedRng([0]) })).code).toBe(
      'EVAL-E006',
    );
  });

  it('[EVAL-R009] rotations affect later local translations', () => {
    const stream = run(transform('rz', Math.PI / 2), transform('x', 1), command('VERTEX'));
    const position = vertexPositions(stream)[0];
    expect(position?.[0]).toBeCloseTo(0);
    expect(position?.[1]).toBeCloseTo(1);
  });

  it('[EVAL-R009] HASH updates the shared spatial hash', () => {
    const model = scene(
      [
        rule('START', 1, transform('x', 1), command('HASH'), command('H')),
        rule('H', 0, command('VERTEX')),
        rule('H', 1, transform('x', 5), command('VERTEX')),
      ],
      { selectors: [selector('H', 'autohash')] },
    );
    const stream = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(vertexPositions(stream)).toEqual([[6, 0, 0]]);
  });

  it('[EVAL-R009] POP on an empty stack is EVAL-E007', () => {
    const model = scene([rule('START', 1, command('POP'))], {
      settings: { startshape: 'START' },
    });
    expect(error(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) })).code).toBe('EVAL-E007');
  });
});
