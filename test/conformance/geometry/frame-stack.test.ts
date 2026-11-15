import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream } from '../../../src/ir/index.js';
import { command, ok, rule, scene, scriptedRng, transform } from '../evaluator/helpers.js';
import { stream, build, error, frame, position, vertex } from './helpers.js';

describe('geometry frame consumption', () => {
  it('[GEO-R001] consumes the evaluator-resolved frame-stack result', () => {
    const model = scene(
      [
        rule(
          'START',
          1,
          transform('x', 1),
          command('PUSH'),
          transform('x', 2),
          command('POP'),
          command('VERTEX'),
        ),
      ],
      { settings: { startshape: 'START' } },
    );
    const evaluated = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    const buffers = build(evaluated);
    expect(position(buffers, 0)).toEqual([1, 0, 0]);
    expect(buffers.bones).toHaveLength(1);
  });

  it('[GEO-R001] preserves command stream order in the output buffers', () => {
    const commands = stream(
      vertex(frame({ position: [0, 0, 0] })),
      vertex(frame({ position: [3, 0, 0] })),
      vertex(frame({ position: [7, 0, 0] })),
    );
    const buffers = build(commands);
    expect(position(buffers, 0)).toEqual([0, 0, 0]);
    expect(position(buffers, 1)).toEqual([3, 0, 0]);
    expect(position(buffers, 2)).toEqual([7, 0, 0]);
  });

  it('[GEO-R001] returns GEO-E001 for structurally invalid streams', () => {
    const cases: unknown[] = [
      null,
      { irVersion: 1 },
      { irVersion: 1, commands: 'not-an-array' },
      { irVersion: 1, commands: [{ kind: 'mystery' }] },
      { irVersion: 1, commands: [{ kind: 'vertex', frame: { position: [0, 0] } }] },
    ];
    for (const malformed of cases) {
      expect(error(buildGeometry(malformed as CommandStream)).code).toBe('GEO-E001');
    }
  });

  it('[GEO-R001] does not throw for unexpected input values', () => {
    expect(() => buildGeometry(undefined as unknown as CommandStream)).not.toThrow();
  });
});
