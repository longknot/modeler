import { describe, expect, it } from 'vitest';
import { applyTransform, rootFrame } from '../../../src/evaluator/frame.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { evaluateSource } from '../geometry/linerule-helpers.js';
import { command, rule, scene, scriptedRng, transform } from './helpers.js';

function result(source: string) {
  const r = evaluateSource(source);
  if (!r.ok) throw new Error(JSON.stringify(r.diagnostics));
  return r.stream;
}

describe('scaled growth', () => {
  it.each(['x', 'y', 'z'] as const)('[EVAL-R019] scales local %s translation', (axis) => {
    const frame = rootFrame();
    applyTransform(frame, { kind: 'transform', key: 's', value: 0.1, unit: null });
    applyTransform(frame, { kind: 'transform', key: axis, value: 2, unit: null });
    expect(frame.position[['x', 'y', 'z'].indexOf(axis)]).toBeCloseTo(0.2);
  });
  it('[EVAL-R019] preserves signed scale, rotation and transform source order', () => {
    for (const [scale, expected] of [
      [-2, -2],
      [0, 0],
      [2, 2],
    ] as const) {
      const f = rootFrame();
      f.scale = scale;
      applyTransform(f, { kind: 'transform', key: 'ry', value: Math.PI / 2, unit: null });
      applyTransform(f, { kind: 'transform', key: 'z', value: 1, unit: null });
      expect(f.position[0]).toBeCloseTo(expected);
    }
    const a = result('startshape S\nrule S { s 2 x 1 VERTEX }').commands[0];
    const b = result('startshape S\nrule S { x 1 s 2 VERTEX }').commands[0];
    expect(a?.kind === 'vertex' && a.frame.position[0]).toBe(2);
    expect(b?.kind === 'vertex' && b.frame.position[0]).toBe(1);
  });
  it.each([':', '*'])(
    '[EVAL-R019] composes %s track position with incoming scale before sampled scale',
    (clause) => {
      const s = result(
        `startshape S\nrule S { CHILD { s 2 } }\nrule CHILD ${clause} TRACK { VERTEX }\nrule TRACK { FRAME { x 1 s 3 } }`,
      );
      const c = s.commands[0];
      expect(c?.kind === 'vertex' && c.frame.position).toEqual([2, 0, 0]);
      expect(c?.kind === 'vertex' && c.frame.scale).toBe(6);
    },
  );
  it.each(['dfs', 'bfs'])(
    '[EVAL-R020] %s prunes at equality before hard limits or RNG',
    (evalmode) => {
      const model = scene(
        [
          rule(
            'S',
            1,
            command('VERTEX'),
            command('S', { kind: 'shape', items: [transform('s', 0.5)] }),
          ),
        ],
        { settings: { startshape: 'S', minsize: 0.125, evalmode: evalmode as 'dfs' | 'bfs' } },
      );
      const rng = scriptedRng([0]);
      const r = evaluate(model, { seed: 1, t: 0, rng, limits: { depth: 2 } });
      expect(r.ok).toBe(true);
      if (r.ok)
        expect(r.stream.commands.map((c) => (c.kind === 'vertex' ? c.frame.scale : 0))).toEqual([
          1, 0.5, 0.25,
        ]);
      expect(rng.calls).toHaveLength(3);
    },
  );
  it('[EVAL-R019] [EVAL-R020] terminates recursive growth with shrinking step lengths', () => {
    const source = 'startshape S\nminsize .125\nrule S { LINETO { z 1 s .5 } S {} }';
    const s = result(source);
    expect(s.commands).toHaveLength(3);
    expect(
      s.commands.map((c) => (c.kind === 'segment' ? c.to.position[2] - c.from.position[2] : 0)),
    ).toEqual([1, 0.5, 0.25]);
    expect(result(source)).toEqual(s);
  });
  it('[EVAL-R020] prunes startshape and reflected invocations but leaves profile and camera templates intact', () => {
    const s = result(
      'startshape S\nminsize 1\nlinerule P\ncamerarule C\nrule S { VERTEX }\nrule P { VERTEX { x 1 } VERTEX { y 1 } VERTEX { x -1 } CLOSE }\nrule C { FRAME { z -10 } }',
    );
    expect(s.commands).toEqual([]);
    expect(s.lineProfile?.points).toHaveLength(3);
    expect(s.camera?.position).toEqual([0, 0, -10]);
    expect(
      result('startshape S\nminsize .2\nrule S { END { s -.1 } }\nrule END { VERTEX }').commands,
    ).toEqual([]);
  });
  it.each([null, 0])('[EVAL-R020] disabled cutoff %s retains live recursion errors', (minsize) => {
    const model = scene([rule('S', 1, command('S'))], { settings: { startshape: 'S', minsize } });
    const r = evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]), limits: { depth: 2 } });
    expect(r.ok ? null : r.diagnostics[0]?.code).toBe('EVAL-E003');
  });
  it.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    '[EVAL-R020] rejects invalid minsize %s as a value',
    (minsize) => {
      const model = scene([rule('S', 1, command('VERTEX'))], {
        settings: { startshape: 'S', minsize },
      });
      const r = evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]) });
      expect(r.ok ? null : r.diagnostics[0]?.code).toBe('EVAL-E008');
    },
  );
  it('[EVAL-R020] does not truncate bounded draws inside a live invocation', () => {
    expect(
      result('startshape S\nminsize .5\nrule S { 5*{} LINETO { z 1 s .1 } }').commands,
    ).toHaveLength(5);
  });
});

it('[EVAL-R020] prunes scaled light recursion without pruning geometry or nested camera tracks', () => {
  const s = result(
    'startshape S\nminsize .3\nlightrule LAMPS\ncamerarule C\nrule S { VERTEX }\nrule LAMPS { LIGHT { z 1 R 1 } LAMPS { s .5 } }\nrule C { D { s .1 } }\nrule D { FRAME { z -10 } }',
  );
  expect(s.commands).toHaveLength(1);
  expect(s.lights?.map((light) => light.position[2])).toEqual([1, 0.5]);
  expect(s.camera?.position[2]).toBeCloseTo(-1);
});
it('[EVAL-R020] live branches retain hard limits and unknown references still fail', () => {
  const model = scene(
    [rule('S', 1, command('S', { kind: 'shape', items: [transform('s', 0.5)] }))],
    { settings: { startshape: 'S', minsize: 0.00001 } },
  );
  const r = evaluate(model, { seed: 1, t: 0, rng: scriptedRng([0]), limits: { depth: 1 } });
  expect(r.ok ? null : r.diagnostics[0]?.code).toBe('EVAL-E003');
  const unknown = evaluateSource('startshape S\nminsize .5\nrule S { UNKNOWN { s .001 } }');
  expect(unknown.ok ? null : unknown.diagnostics[0]?.code).toBe('EVAL-E006');
});
