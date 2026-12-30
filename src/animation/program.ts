import {
  applyRotation,
  applyTrackFrame,
  applyTransformValue,
  cloneFrame,
  unitOrientation,
} from '../evaluator/frame.js';
import type { MutableFrame } from '../evaluator/frame.js';
import { type Frame, type LiveValue, type Transform, isQuaternionTransform } from '../ir/types.js';
import { toRadians } from '../language/units.js';
import { normalizeQuat, rotateVector } from '../math/quaternions.js';
import { sampleTrack } from './tracks.js';
import type { Track } from './tracks.js';

/** Private immutable expressions recorded by the ordinary evaluator. */
export type FrameProgram =
  | { readonly kind: 'constant'; readonly frame: Frame }
  | { readonly kind: 'transform'; readonly input: FrameProgram; readonly transform: Transform }
  | { readonly kind: 'fixed-track'; readonly input: FrameProgram; readonly frame: Frame }
  | { readonly kind: 'track'; readonly input: FrameProgram; readonly track: Track };

interface ReplayStep {
  readonly node: FrameProgram;
  readonly parent: number;
  reuse: boolean;
}

interface PreparedPrograms {
  readonly steps: readonly Readonly<ReplayStep>[];
  readonly outputs: readonly number[];
}

/** Resolve the immutable graph once, preserving the original first-use order. */
export function preparePrograms(outputs: readonly FrameProgram[]): PreparedPrograms {
  const indices = new Map<FrameProgram, number>();
  const steps: ReplayStep[] = [];
  const consumers: number[] = [];
  const pending: FrameProgram[] = [];
  const slots = outputs.map((output) => {
    let node = output;
    let parent = indices.get(node);
    while (parent === undefined) {
      pending.push(node);
      if (node.kind === 'constant') {
        parent = -1;
        break;
      }
      node = node.input;
      parent = indices.get(node);
    }
    for (let next = pending.pop(); next; next = pending.pop()) {
      if (parent >= 0) consumers[parent] = (consumers[parent] ?? 0) + 1;
      const index = steps.length;
      indices.set(next, index);
      steps.push({ node: next, parent, reuse: false });
      consumers.push(0);
      parent = index;
    }
    // A requested pose is observable even if it is also another node's input.
    consumers[parent] = (consumers[parent] ?? 0) + 1;
    return parent;
  });
  for (const step of steps) step.reuse = step.parent >= 0 && consumers[step.parent] === 1;
  return { steps, outputs: slots };
}

/** Replay only sample-local state. The same schedule serves every seek. */
export function samplePrograms(
  { steps, outputs }: PreparedPrograms,
  t: number,
  connections?: ReadonlySet<Track>,
  liveValues?: ReadonlyMap<string, LiveValue>,
): readonly MutableFrame[] {
  // A missed link must also fail when its body emitted no geometry. Reuse
  // these checks across all retained outputs belonging to this sample.
  const resolved = connections?.size ? new Map<Track, Frame | null>() : undefined;
  if (connections && resolved) {
    for (const track of connections) resolved.set(track, sampleTrack(track, t));
  }
  const sampled = new Array<MutableFrame>(steps.length);
  let index = 0;
  for (const { node, parent, reuse } of steps) {
    if (node.kind === 'constant') {
      sampled[index++] = cloneFrame(node.frame);
      continue;
    }
    const input = sampled[parent];
    if (!input) throw new Error('Unresolved frame parent');
    const frame = reuse ? input : cloneFrame(input);
    // Keep cloneFrame's normalization boundary even for a no-op track.
    if (reuse) frame.orientation = unitOrientation(frame.orientation);
    if (node.kind === 'transform') {
      if (isQuaternionTransform(node.transform)) {
        const supplied = liveValues?.get(node.transform.live.name);
        applyRotation(frame, typeof supplied === 'object' ? supplied : node.transform.value);
      } else {
        const { key, value, live } = node.transform;
        const supplied = live && liveValues?.get(live.name);
        const scalar =
          typeof supplied !== 'number'
            ? value
            : live?.angleMode
              ? toRadians(supplied, null, live.angleMode)
              : supplied;
        applyTransformValue(frame, key, scalar);
      }
    } else {
      const track =
        node.kind === 'track'
          ? (resolved?.get(node.track) ?? sampleTrack(node.track, t))
          : node.frame;
      if (track !== null) applyTrackFrame(frame, track);
    }
    sampled[index++] = frame;
  }
  return outputs.map((output) => {
    const value = sampled[output];
    if (value === undefined) throw new Error('Unresolved frame program');
    return value;
  });
}

export const IDENTITY_MATRIX = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

/** Use the shared unit-orientation boundary and independent scalar scale. */
export function poseMatrix(frame: Frame): Float32Array {
  const q = normalizeQuat(frame.orientation);
  if (q === null) throw new Error('Degenerate retained orientation');
  const columns = (
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as const
  ).map((axis) =>
    rotateVector(q, [axis[0] * frame.scale, axis[1] * frame.scale, axis[2] * frame.scale]),
  );
  return Float32Array.from([
    ...(columns[0] ?? [0, 0, 0]),
    0,
    ...(columns[1] ?? [0, 0, 0]),
    0,
    ...(columns[2] ?? [0, 0, 0]),
    0,
    ...frame.position,
    1,
  ]);
}
