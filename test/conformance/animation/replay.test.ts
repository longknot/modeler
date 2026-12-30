import { afterEach, expect, it, vi } from 'vitest';
import * as program from '../../../src/animation/program.js';
import type { FrameProgram } from '../../../src/animation/program.js';
import { type Track, sampleTrack } from '../../../src/animation/tracks.js';
import * as frames from '../../../src/evaluator/frame.js';
import { createModeler } from '../../../src/index.js';
import type { Frame } from '../../../src/ir/index.js';
import { axisAngle } from '../../../src/math/quaternions.js';
import { fakeBackend } from '../api/helpers.js';

afterEach(() => {
  vi.restoreAllMocks();
});

function move(input: FrameProgram, key: string, value: number): FrameProgram {
  return { kind: 'transform', input, transform: { kind: 'transform', key, value, unit: null } };
}

it('[ANIM-R087] prepares once per plan and preserves output order', () => {
  const prepare = vi.spyOn(program, 'preparePrograms');
  const sample = vi.spyOn(program, 'samplePrograms');
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const scene = `startshape S
duration 1
fps 1
param live float X = 0 [-2,2]
rule S : MOVE { PART["base"] { x $X } }
rule PART { BALL {} ANCHOR["end"] { z 1 } }
rule MOVE { FRAME {} FRAME { y 2 } }`;
  expect(view.compile(scene)).toEqual({ ok: true, diagnostics: [] });
  // Rigid binding analysis also samples one root at compile time. Only
  // the retained plan contains the bone and both moving anchors.
  const compileOutputs = () => prepare.mock.calls.map(([outputs]) => outputs.length);
  expect(compileOutputs()).toEqual([1, 3]);
  const retained = prepare.mock.results[1]?.value;
  sample.mockClear();
  view.seek(0.5);
  view.setLiveParams({ X: 2 });
  expect(view.getAnchors().map((a) => a.position)).toEqual([
    [2, 1, 0],
    [2, 1, 1],
  ]);
  view.seek(0);
  expect(backend.state.uploads).toHaveLength(1);
  expect(compileOutputs()).toEqual([1, 3]);
  expect(sample).toHaveBeenCalledTimes(3);
  for (const [schedule] of sample.mock.calls) expect(schedule).toBe(retained);
  expect(view.compile(scene).ok).toBe(true);
  expect(compileOutputs()).toEqual([1, 3, 1, 3]);
  expect(prepare.mock.results[3]?.value).not.toBe(retained);
  view.dispose();
});

it('[ANIM-R087] schedules deep shared programs iteratively without revisiting links on seek', () => {
  let tip: FrameProgram = { kind: 'constant', frame: frames.rootFrame() };
  for (let i = 0; i < 12000; i++) tip = move(tip, 'x', 1);
  const parent = vi.fn(() => tip);
  const leaf: FrameProgram = {
    kind: 'fixed-track',
    get input() {
      return parent();
    },
    frame: frames.rootFrame(),
  };
  const schedule = program.preparePrograms([leaf, leaf]);
  parent.mockClear();
  for (const t of [0, 1, 0]) {
    const [a, b] = program.samplePrograms(schedule, t);
    expect(a?.position).toEqual([12000, 0, 0]);
    expect(a).toBe(b);
  }
  expect(parent).not.toHaveBeenCalled();
});

it('[ANIM-R088] reuses only unobserved single-child frames', () => {
  const source = frames.rootFrame();
  const root: FrameProgram = { kind: 'constant', frame: source };
  const fork = move(root, 'x', 1);
  const mount = move(fork, 'y', 2);
  const wheel = move(mount, 'z', 3);
  const arm = move(fork, 'x', 4);
  const hand = move(arm, 'y', 5);
  const schedule = program.preparePrograms([wheel, hand, mount, wheel]);
  const clone = vi.spyOn(frames, 'cloneFrame');
  const apply = vi.spyOn(frames, 'applyTransformValue');
  const out = program.samplePrograms(schedule, 0);
  // Only the constant, both children of fork and the child of mount need copies.
  expect(clone).toHaveBeenCalledTimes(4);
  expect(apply).toHaveBeenCalledTimes(5);
  expect(out.map((f) => f.position)).toEqual([
    [1, 2, 3],
    [5, 5, 0],
    [1, 2, 0],
    [1, 2, 3],
  ]);
  expect(source).toStrictEqual(frames.rootFrame());
});

it('[ANIM-R089] matches ordered clones across seeks and errors', () => {
  const base: Frame = {
    ...frames.rootFrame(),
    orientation: [-0, 0.23, 0.17, 0.98],
    material: { glossiness: 0.2 },
  };
  const fixed: Frame = { ...frames.rootFrame(), orientation: axisAngle('y', 0.279), scale: 1.2 };
  const track: Track = {
    rate: 1,
    clock: { offset: 1, reverse: true },
    frames: [frames.rootFrame(), fixed],
  };
  const input: FrameProgram = { kind: 'track', input: { kind: 'constant', frame: base }, track };
  const live: FrameProgram = {
    kind: 'transform',
    input,
    transform: {
      kind: 'transform',
      key: 'rz',
      unit: null,
      value: 0.1,
      live: { name: 'Turn', min: -180, max: 180, angleMode: 'degrees' },
    },
  };
  const attached: FrameProgram = { kind: 'fixed-track', input: live, frame: fixed };
  const empty: FrameProgram = { kind: 'track', input: attached, track: { rate: 1, frames: [] } };
  const tip = move(empty, 'x', 0.73);
  const schedule = program.preparePrograms([tip]);
  const saved = structuredClone(tip);
  const previous = program.samplePrograms(schedule, 0);
  const snapshot = structuredClone(previous);
  for (const [time, angle] of [
    [0, undefined],
    [1, 31],
    [0.25, -73],
    [0, undefined],
  ] as const) {
    const values = angle === undefined ? undefined : new Map([['Turn', angle]]);
    const a = frames.cloneFrame(base);
    const b = frames.cloneFrame(a);
    const key = sampleTrack(track, time);
    if (!key) throw Error('missing key');
    frames.applyTrackFrame(b, key);
    const c = frames.cloneFrame(b);
    frames.applyTransformValue(c, 'rz', angle === undefined ? 0.1 : (angle * Math.PI) / 180);
    const d = frames.cloneFrame(c);
    frames.applyTrackFrame(d, fixed);
    const e = frames.cloneFrame(d);
    const expected = frames.cloneFrame(e);
    frames.applyTransformValue(expected, 'x', 0.73);
    const actual = program.samplePrograms(schedule, time, undefined, values);
    expect(actual).toStrictEqual([expected]);
    expect(actual[0]?.position).not.toBe(previous[0]?.position);
    expect(actual[0]?.material).not.toBe(base.material);
  }
  expect(previous).toStrictEqual(snapshot);
  expect(tip).toStrictEqual(saved);

  const noOutputs = program.preparePrograms([]);
  const link: Track = {
    rate: 1,
    frames: [frames.rootFrame(), { ...frames.rootFrame(), position: [4, 0, 0] }],
    connections: [
      {
        name: 'G',
        radius: 1,
        invertInput: false,
        guide: [{ ...frames.rootFrame(), position: [1, 0, 0] }],
      },
    ],
  };
  const links = new Set([link]);
  expect(program.samplePrograms(noOutputs, 0, links)).toEqual([]);
  expect(() => program.samplePrograms(noOutputs, 1, links)).toThrowError(
    expect.objectContaining({
      diagnostic: expect.objectContaining({ code: 'ANIM-E008', rule: 'G' }),
    }),
  );
  expect(program.samplePrograms(noOutputs, 0, links)).toEqual([]);
});

it('[ANIM-R089] preserves signed zeros and detaches each sample even through empty tracks', () => {
  const base: Frame = { ...frames.rootFrame(), position: [-0, 0, 0], orientation: [-0, 0, 0, 1] };
  const pass: FrameProgram = {
    kind: 'track',
    input: { kind: 'constant', frame: base },
    track: { rate: 1, frames: [] },
  };
  const schedule = program.preparePrograms([pass]);
  const [pose] = program.samplePrograms(schedule, 0);
  if (!pose) throw new Error('Missing output');
  expect(pose.position[0]).toBe(-0);
  expect(pose.orientation[0]).toBe(-0);
  pose.position[0] = 4;
  pose.orientation[0] = 1;
  expect(base.position[0]).toBe(-0);
  expect(base.orientation[0]).toBe(-0);
  expect(program.samplePrograms(schedule, 0)).toStrictEqual([base]);
});
