import { expect, it, vi } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import * as frames from '../../../src/evaluator/frame.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { lowerOk } from '../params/helpers.js';
it('[EVAL-R041] skips unused snapshots and preserves frame semantics', () => {
  const run = (s: string) =>
    evaluate(lowerOk(s).document.scene, { seed: 0, t: 0, rng: createMulberry32() });
  const spy = vi.spyOn(frames, 'cloneFrame');
  try {
    const s = 'startshape M\nrule M { MOVE {} MOVE {} }\nrule MOVE { z 1 VERTEX }';
    const base = run(s);
    expect(base.ok).toBe(true);
    const ordinary = spy.mock.calls.length;
    spy.mockClear();
    expect(run(s + String.raw` rule UNUSED { 2*{} { MOVE {} \ MOVE {} } }`)).toEqual(base);
    expect(spy.mock.calls.length).toBeGreaterThan(ordinary);
  } finally {
    spy.mockRestore();
  }
  const frame = frames.rootFrame();
  frame.orientation = [0, 0, 0, 4];
  const copy = frames.cloneFrame(frame);
  frames.applyTransformValue(copy, 'x', 2);
  copy.color[0] = 1;
  copy.weight[1] = 2;
  expect(copy.orientation).toEqual([0, 0, 0, 1]);
  expect(copy.position).toEqual([2, 0, 0]);
  expect(frame).toEqual({ ...frames.rootFrame(), orientation: [0, 0, 0, 4] });
});
