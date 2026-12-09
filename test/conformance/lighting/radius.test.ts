import { expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { validateCommandStream } from '../../../src/ir/validate.js';
import { snapshotFrame } from '../../../src/render/validation.js';
import { fakeBackend } from '../api/helpers.js';
import { frame } from '../render/helpers.js';
import { streamOk } from './helpers.js';
it('[RND-R056] resolves inherited signed/default/zero scale and preserves rule pruning', () => {
  const stream = streamOk(
    'startshape S\nlightrule L\nminsize 0.1\nrule S {}\nrule L { LIGHT {} INNER {s 2} LIGHT {x 3 s 0} INNER {s 0} }\nrule INNER {LIGHT {s -0.25}}',
  );
  expect(stream.lights?.map((l) => l.radius)).toEqual([1, 0.5, 0]);
  expect(stream.lights?.[2]?.position).toEqual([3, 0, 0]);
});
it('[RND-R056] retained light radius matches reference scale across seeks without geometry rebuild', () => {
  const source =
    'startshape S\nlightrule L\nfps 10\nrule S {}\nrule L : PATH {LIGHT {R 1}}\nrule PATH fps 10 { FRAME {s 0.25} FRAME {s 4} }';
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const times = [0, 0.05, 0.1, 0.05];
  const reference = times.map((t) => streamOk(source, t).lights);
  const evaluateSpy = vi.spyOn(evaluator, 'evaluate');
  for (const [i, t] of times.entries()) {
    view.seek(t);
    expect(backend.state.renders.at(-1)?.lights).toEqual(reference[i]);
  }
  expect(backend.state.renders[0]?.lights?.[0]?.radius).toBe(0.25);
  expect(backend.state.renders.at(-1)?.lights?.[0]?.radius).toBeGreaterThan(0.25);
  expect(evaluateSpy).not.toHaveBeenCalled();
  evaluateSpy.mockRestore();
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
it('[RND-R057] snapshots radius and validates optional finite nonnegative light radius', () => {
  const input = {
    ...frame(),
    lights: [
      {
        position: [0, 0, 0] as [number, number, number],
        color: [1, 1, 1] as [number, number, number],
        radius: 2,
      },
    ],
  };
  const saved = snapshotFrame(input);
  if (input.lights[0]) input.lights[0].radius = 3;
  expect(saved.lights?.[0]?.radius).toBe(2);
  for (const radius of [-1, Number.NaN, Number.POSITIVE_INFINITY, null, '1']) {
    expect(() =>
      snapshotFrame({ ...input, lights: [{ ...input.lights[0], radius }] } as never),
    ).toThrow(expect.objectContaining({ code: 'RND-E008' }));
    expect(
      validateCommandStream({
        irVersion: 1,
        commands: [],
        lights: [{ ...input.lights[0], radius }],
      }).ok,
    ).toBe(false);
  }
  expect(
    snapshotFrame({ ...input, lights: [{ position: [0, 0, 0], color: [1, 1, 1] }] }).lights?.[0]
      ?.radius,
  ).toBeUndefined();
});
