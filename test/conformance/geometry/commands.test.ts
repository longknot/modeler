import { describe, expect, it } from 'vitest';

import { evaluate } from '../../../src/evaluator/index.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { command, ok, rule, scene, scriptedRng, transform } from '../evaluator/helpers.js';
import { stream, build, error, frame, normal, position, segment, vertex } from './helpers.js';

const START = frame({ position: [0, 0, 0] });
const END = frame({ position: [2, 0, 0] });

describe('geometry drawable commands', () => {
  it('[GEO-R002] VERTEX emits one vertex without extending a segment', () => {
    const buffers = build(stream(vertex(frame({ position: [1, 2, 3] }))));
    expect(buffers.bones).toHaveLength(1);
    expect(position(buffers, 0)).toEqual([1, 2, 3]);
    expect(normal(buffers, 0)).toEqual([0, 0, 1]);
  });

  it('[GEO-R002] straight segment aliases emit one six-vertex ribbon', () => {
    for (const name of ['LINETO', 'SLINETO', 'ALINETO', 'AMOVETO']) {
      const buffers = build(stream(segment(START, END, name)));
      expect(buffers.bones).toHaveLength(6);
      expect(position(buffers, 0)).toEqual([0, -0.5, 0]);
      expect(position(buffers, 1)).toEqual([2, -0.5, 0]);
      expect(position(buffers, 2)).toEqual([2, 0.5, 0]);
    }
  });

  it('[GEO-R002] an omitted command is a straight segment', () => {
    const buffers = build(stream(segment(START, END)));
    expect(buffers.bones).toHaveLength(6);
  });

  it('[GEO-R002] straight ribbons taper by endpoint scale', () => {
    const buffers = build(
      stream(
        segment(frame({ position: [0, 0, 0], scale: 1 }), frame({ position: [2, 0, 0], scale: 3 })),
      ),
    );
    expect(position(buffers, 0)).toEqual([0, -0.5, 0]);
    expect(position(buffers, 1)).toEqual([2, -1.5, 0]);
    expect(position(buffers, 2)).toEqual([2, 1.5, 0]);
  });

  it('[GEO-R002] BLENDTO emits BLEND_STEPS ribbon quads', () => {
    const result = build(stream(segment(START, END, 'BLENDTO')));
    expect(result.bones).toHaveLength(8 * 6);
  });

  it('[GEO-R002] MOVETO produces no command and therefore no geometry', () => {
    const model = scene(
      [rule('START', 1, command('MOVETO', { kind: 'shape', items: [transform('x', 4)] }))],
      { settings: { startshape: 'START' } },
    );
    const evaluated = ok(evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) }));
    expect(evaluated.commands).toHaveLength(0);
    expect(build(evaluated).bones).toHaveLength(0);
  });

  it('[GEO-R002] isosurface commands are ignored by the geometry builder', () => {
    const buffers = build(stream({ kind: 'isosurface', name: 'BLOB', frame: frame() }));
    expect(buffers.bones).toHaveLength(0);
  });

  it('[GEO-R002] an unknown segment command is GEO-E002', () => {
    const result = buildGeometry(stream(segment(START, END, 'SPIRALTO')));
    expect(error(result).code).toBe('GEO-E002');
  });

  it('[GEO-R002] segment command matching is case-insensitive', () => {
    expect(build(stream(segment(START, END, 'lineto'))).bones).toHaveLength(6);
    expect(build(stream(segment(START, END, 'BlendTo'))).bones).toHaveLength(8 * 6);
  });

  it('[GEO-R002] a non-string segment command is GEO-E001', () => {
    const malformed = {
      kind: 'segment',
      from: START,
      to: END,
      command: 42,
    } as unknown as Parameters<typeof stream>[0];
    expect(error(buildGeometry(stream(malformed))).code).toBe('GEO-E001');
  });
});
