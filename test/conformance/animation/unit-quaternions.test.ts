import { expect, it } from 'vitest';
import { ProgramAnalysis, trackBounds } from '../../../src/animation/analysis.js';
import { cameraTargetIsSafe } from '../../../src/animation/camera-proof.js';
import { preparePrograms, samplePrograms } from '../../../src/animation/program.js';
import type { FrameProgram } from '../../../src/animation/program.js';
import { interpolateFrame, sampleTrack } from '../../../src/animation/tracks.js';
import { applyTrackFrame, applyTransform, rootFrame } from '../../../src/evaluator/frame.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Frame, Quat } from '../../../src/ir/index.js';
import {
  axisAngle,
  normalizeQuat,
  rotateVector,
  slerpQuat,
} from '../../../src/math/quaternions.js';
import { evaluateSource } from '../geometry/linerule-helpers.js';

const I: Quat = [0, 0, 0, 1];
const frame = (orientation: Quat = I, extra: Partial<Frame> = {}): Frame => ({
  ...rootFrame(),
  orientation,
  ...extra,
});
function close(a: readonly number[] | null | undefined, b: readonly number[]) {
  expect(a).toHaveLength(b.length);
  b.forEach((value, i) => expect(a?.[i]).toBeCloseTo(value, 12));
}
function unit(q: readonly number[] | undefined | null) {
  expect(q && Math.hypot(...q)).toBeCloseTo(1, 14);
}

it('[ANIM-R035] follows constant angular speed at quarter samples and unit endpoint/clamped samples', () => {
  const track = {
    rate: 1,
    frames: [
      frame([0, 0, 0, 4]),
      frame(axisAngle('z', (2 * Math.PI) / 3).map((v) => v * 3) as unknown as Quat),
    ],
  };
  const saved = structuredClone(track);
  for (const t of [-1, 0, 0.25, 0.5, 0.75, 1, 10]) {
    const sampled = sampleTrack(track, t);
    unit(sampled?.orientation);
    close(sampled && rotateVector(sampled.orientation, [1, 0, 0]), [
      Math.cos((Math.max(0, Math.min(1, t)) * 2 * Math.PI) / 3),
      Math.sin((Math.max(0, Math.min(1, t)) * 2 * Math.PI) / 3),
      0,
    ]);
  }
  unit(sampleTrack({ rate: 1, frames: [frame([0, 0, 0, 2])] }, 5)?.orientation);
  expect(sampleTrack({ rate: 1, frames: [] }, 0)).toBeNull();
  expect(track).toEqual(saved);
});

it('[ANIM-R035] chooses the short arc and retains deterministic 180-degree ties', () => {
  close(rotateVector(slerpQuat(I, axisAngle('z', (3 * Math.PI) / 2), 0.5) ?? I, [1, 0, 0]), [
    Math.SQRT1_2,
    -Math.SQRT1_2,
    0,
  ]);
  close(rotateVector(slerpQuat(I, [0, 0, 1, 0], 0.5) ?? I, [1, 0, 0]), [0, 1, 0]);
  close(rotateVector(slerpQuat(I, [0, 0, -1, 0], 0.5) ?? I, [1, 0, 0]), [0, -1, 0]);
});

it('[ANIM-R035] handles antipodal and near-coincident keys without collapse', () => {
  for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const q = slerpQuat(I, [0, 0, 0, -1], t);
    unit(q);
    close(q, I);
    const tiny = slerpQuat(I, axisAngle('x', 2e-8), t);
    unit(tiny);
    close(tiny, axisAngle('x', t * 2e-8));
  }
});

it('[ANIM-R035] keeps scalar/vector attributes linear and requires intermediate keys for full turns', () => {
  const a = frame(I, { scale: 2, position: [1, 2, 3], color: [0, 1, 2, 3], weight: [1, 2, 3, 4] });
  const b = frame([0, 0, 0, -1], {
    scale: 6,
    position: [5, 6, 7],
    color: [4, 5, 6, 7],
    weight: [5, 6, 7, 8],
  });
  const f = interpolateFrame(a, b, 0.25);
  close(f.position, [2, 3, 4]);
  close(f.color, [1, 2, 3, 4]);
  close(f.weight, [2, 3, 4, 5]);
  expect(f.scale).toBe(3);
  unit(f.orientation);
  const track = {
    rate: 1,
    frames: [0, 1, 2, 3, 4].map((n) => frame(axisAngle('z', (n * Math.PI) / 2))),
  };
  close(rotateVector(sampleTrack(track, 1)?.orientation ?? I, [1, 0, 0]), [0, 1, 0]);
  close(
    rotateVector(sampleTrack({ rate: 1, frames: [a, b] }, 0.5)?.orientation ?? I, [1, 0, 0]),
    [1, 0, 0],
  );
});

it('[ANIM-R036] normalizes frame inputs/composition and preserves explicit scale in replay', () => {
  const f = { ...rootFrame(), orientation: [0, 0, 0, 4] as [number, number, number, number] };
  applyTrackFrame(
    f,
    frame(axisAngle('z', Math.PI / 2).map((v) => v * 3) as unknown as Quat, { scale: 2 }),
  );
  applyTransform(f, { kind: 'transform', unit: null, key: 'x', value: 1 });
  close(f.position, [0, 2, 0]);
  unit(f.orientation);
  expect(f.scale).toBe(2);
  const program: FrameProgram = {
    kind: 'transform',
    input: {
      kind: 'track',
      input: { kind: 'constant', frame: frame() },
      track: { rate: 1, frames: [frame(), frame(axisAngle('z', Math.PI / 2), { scale: 3 })] },
    },
    transform: { kind: 'transform', unit: null, key: 'x', value: 1 },
  };
  const sampled = samplePrograms(preparePrograms([program]), 0.5)[0];
  close(sampled?.position, [Math.SQRT2, Math.SQRT2, 0]);
  unit(sampled?.orientation);
  expect(sampled?.scale).toBe(2);
});

it('[ANIM-R036] composes nested rotation tracks without changing child distances', () => {
  const result = evaluateSource(
    'startshape S\nrule S : Z {CHILD {x 1}}\nrule CHILD : X {VERTEX {y 1} VERTEX {z 1} VERTEX {}}\nrule Z fps 1 {FRAME {} FRAME {rz 90}}\nrule X fps 1 {FRAME {} FRAME {rx 90}}',
    0.5,
  );
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  const vertices = result.stream.commands.filter((c) => c.kind === 'vertex');
  close(vertices[0]?.frame.position, [Math.SQRT1_2 - 0.5, Math.SQRT1_2 + 0.5, Math.SQRT1_2]);
  close(vertices[1]?.frame.position, [Math.SQRT1_2 + 0.5, Math.SQRT1_2 - 0.5, Math.SQRT1_2]);
  close(vertices[2]?.frame.position, [Math.SQRT1_2, Math.SQRT1_2, 0]);
  for (const v of vertices) unit(v.frame.orientation);
});

it('[ANIM-R036] [GEO-R061] normalizes huge finite quaternions and rejects zero/nearzero/nonfinite orientations', () => {
  close(normalizeQuat([1e308, -1e308, 1e308, -1e308]), [0.5, -0.5, 0.5, -0.5]);
  for (const q of [
    [0, 0, 0, 0],
    [0, 0, 0, 1e-13],
    [0, 0, 0, 1e-12],
    [Number.NaN, 0, 0, 1],
    [Number.POSITIVE_INFINITY, 0, 0, 1],
  ] as Quat[]) {
    expect(normalizeQuat(q)).toBeNull();
    expect(slerpQuat(q, I, 0.5)).toBeNull();
    expect(() => applyTrackFrame(rootFrame(), frame(q))).toThrow(
      expect.objectContaining({ diagnostic: expect.objectContaining({ code: 'ANIM-E004' }) }),
    );
    const result = buildGeometry({ irVersion: 1, commands: [{ kind: 'vertex', frame: frame(q) }] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.diagnostics[0]?.code).toBe('GEO-E003');
  }
});

it('[GEO-R061] uses the same normalized frame for explicit geometry, profile offsets and normals without mutation', () => {
  const q = axisAngle('z', Math.PI / 4).map((v) => v * 4) as unknown as Quat;
  const stream: CommandStream = {
    irVersion: 1,
    commands: [
      { kind: 'segment', command: 'LINETO', from: frame(q), to: frame(q, { position: [0, 0, 1] }) },
    ],
    lineProfile: {
      points: [
        { position: [1, 0, 0], normal: [1, 0, 0], color: [0, 0, 0, 0], weight: [0, 0, 0, 0] },
        { position: [1, 1, 0], normal: [1, 0, 0], color: [0, 0, 0, 0], weight: [0, 0, 0, 0] },
      ],
      closed: false,
      cap: false,
    },
  };
  const saved = structuredClone(stream);
  const result = buildGeometry(stream);
  expect(result.ok).toBe(true);
  if (!result.ok) return;
  close(
    [...result.buffers.positions.slice(0, 3)],
    [Math.fround(Math.SQRT1_2), Math.fround(Math.SQRT1_2), 0],
  );
  close(
    [...result.buffers.normals.slice(0, 3)],
    [Math.fround(Math.SQRT1_2), Math.fround(Math.SQRT1_2), 0],
  );
  expect(stream).toEqual(saved);
});

it('[ANIM-R037] simplifies unit orientation bounds without dropping invalid-key or scale safeguards', () => {
  const track = {
    rate: 1,
    frames: [frame(), frame([0, 0, 0, -1], { position: [1, 0, 0], scale: 3 })],
  };
  expect(trackBounds(track).orientationValid).toBe(true);
  const program: FrameProgram = {
    kind: 'transform',
    input: { kind: 'track', input: { kind: 'constant', frame: frame() }, track },
    transform: { kind: 'transform', unit: null, key: 'x', value: 2 },
  };
  expect(new ProgramAnalysis().bounds(program).position).toBe(7);
  expect(trackBounds({ rate: 1, frames: [frame(), frame([0, 0, 0, 0])] }).orientationValid).toBe(
    false,
  );
});

it('[ANIM-R037] preserves camera endpoint/interior singularity detection for tiny and large rotations', () => {
  const target = { rate: 1, frames: [frame(I, { position: [0, 1, 0] })] };
  expect(
    cameraTargetIsSafe({ rate: 1, frames: [frame(), frame(axisAngle('x', 2.08e-8))] }, target),
  ).toBe(false);
  expect(
    cameraTargetIsSafe(
      { rate: 1, frames: [frame(axisAngle('x', -1)), frame(axisAngle('x', 1))] },
      target,
    ),
  ).toBe(false);
  expect(
    cameraTargetIsSafe(
      { rate: 1, frames: [frame(), frame([0, 0, 0, -1])] },
      { rate: 1, frames: [frame(I, { position: [0, 0, 1] })] },
    ),
  ).toBe(true);
});

it('[ANIM-R036] [GEO-R061] accepts valid quaternions just above the shared norm cutoff', () => {
  const q: Quat = [
    -1.398072682378182e-13, -9.581066140684585e-13, 2.0256232494706175e-13, -1.4647234666719152e-13,
  ];
  expect(Math.hypot(...q)).toBeGreaterThan(1e-12);
  unit(normalizeQuat(q));
  const result = buildGeometry({ irVersion: 1, commands: [{ kind: 'vertex', frame: frame(q) }] });
  expect(result.ok).toBe(true);
});
