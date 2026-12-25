import { applyTrackFrame, applyTransformValue, cloneFrame } from '../evaluator/frame.js';
import type { MutableFrame } from '../evaluator/frame.js';
import type { Frame, Transform } from '../ir/index.js';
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

/** Topological replay only: no grammar, selectors, RNG, mesh reads or track generation. */
export function samplePrograms(
  outputs: readonly FrameProgram[],
  t: number,
  connections?: ReadonlySet<Track>,
  liveValues?: ReadonlyMap<string, number>,
): readonly MutableFrame[] {
  // A missed link must also fail when its body emitted no geometry. Reuse
  // these checks across all retained outputs belonging to this sample.
  const resolved = connections?.size ? new Map<Track, Frame | null>() : undefined;
  if (connections && resolved) {
    for (const track of connections) resolved.set(track, sampleTrack(track, t));
  }
  const sampled = new Map<FrameProgram, MutableFrame>();
  for (const output of outputs) {
    const pending = [output];
    while (pending.length > 0) {
      const node = pending[pending.length - 1];
      if (node === undefined) break;
      if (sampled.has(node)) {
        pending.pop();
        continue;
      }
      if (node.kind === 'constant') {
        sampled.set(node, cloneFrame(node.frame));
        pending.pop();
        continue;
      }
      const parent = sampled.get(node.input);
      if (parent === undefined) {
        pending.push(node.input);
        continue;
      }
      const frame = cloneFrame(parent);
      if (node.kind === 'transform') {
        const { key, value, live } = node.transform;
        const supplied = live && liveValues?.get(live.name);
        const scalar =
          supplied === undefined
            ? value
            : live?.angleMode
              ? toRadians(supplied, null, live.angleMode)
              : supplied;
        applyTransformValue(frame, key, scalar);
      } else {
        const track =
          node.kind === 'track'
            ? (resolved?.get(node.track) ?? sampleTrack(node.track, t))
            : node.frame;
        if (track !== null) applyTrackFrame(frame, track);
      }
      sampled.set(node, frame);
      pending.pop();
    }
  }
  return outputs.map((output) => {
    const value = sampled.get(output);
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
