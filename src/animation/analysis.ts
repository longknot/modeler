import { type Frame, isQuaternionTransform } from '../ir/types.js';
import { normalizeQuat } from '../math/quaternions.js';
import type { FrameProgram } from './program.js';
import { type Track, poseRange } from './tracks.js';

export interface FrameBounds {
  readonly scaleMin: number;
  readonly scaleMax: number;
  readonly orientationValid: boolean;
  readonly position: number;
  readonly attributes: number;
  readonly attributesVary: boolean;
}

/** Closest distance to the origin along a spatial line segment, including its interior. */
export function segmentNormMin(a: readonly number[], b: readonly number[]): number {
  const delta = a.map((value, i) => (b[i] ?? 0) - value);
  const dot = delta.reduce((sum, value, i) => sum + value * (a[i] ?? 0), 0);
  const size = delta.reduce((sum, value) => sum + value * value, 0);
  const t = size === 0 ? 0 : Math.min(1, Math.max(0, -dot / size));
  return Math.hypot(...a.map((value, i) => value + t * (delta[i] ?? 0)));
}

function constantBounds(frame: Frame): FrameBounds {
  return {
    scaleMin: frame.scale,
    scaleMax: frame.scale,
    orientationValid: normalizeQuat(frame.orientation) !== null,
    position: Math.hypot(...frame.position),
    attributes: Math.max(...frame.color.map(Math.abs), ...frame.weight.map(Math.abs)),
    attributesVary: false,
  };
}

export function trackBounds(track: Track): FrameBounds {
  const frames = poseRange(track);
  const first = frames[0];
  if (first === undefined) throw new Error('Empty track has no bounds');
  let result = constantBounds(first);
  for (let i = 1; i < frames.length; i++) {
    const frame = frames[i];
    if (frame === undefined) continue;
    const next = constantBounds(frame);
    result = {
      scaleMin: Math.min(result.scaleMin, next.scaleMin),
      scaleMax: Math.max(result.scaleMax, next.scaleMax),
      orientationValid: result.orientationValid && next.orientationValid,
      position: Math.max(result.position, next.position),
      attributes: Math.max(result.attributes, next.attributes),
      attributesVary:
        result.attributesVary ||
        (['color', 'weight'] as const).some((key) =>
          frame[key].some((value, index) => !Object.is(value, first[key][index])),
        ),
    };
  }
  if (track.inverse) {
    return {
      ...result,
      scaleMin: 1 / result.scaleMax,
      scaleMax: 1 / result.scaleMin,
      position: result.position / minScale(result),
    };
  }
  return result;
}

function compose(a: FrameBounds, b: FrameBounds): FrameBounds {
  const scales = [
    a.scaleMin * b.scaleMin,
    a.scaleMin * b.scaleMax,
    a.scaleMax * b.scaleMin,
    a.scaleMax * b.scaleMax,
  ];
  return {
    scaleMin: Math.min(...scales),
    scaleMax: Math.max(...scales),
    orientationValid: a.orientationValid && b.orientationValid,
    position: a.position + maxScale(a) * b.position,
    attributes: a.attributes + b.attributes,
    attributesVary: a.attributesVary || b.attributesVary,
  };
}

export function maxScale(bounds: FrameBounds): number {
  return Math.max(Math.abs(bounds.scaleMin), Math.abs(bounds.scaleMax));
}

export function minScale(bounds: FrameBounds): number {
  return bounds.scaleMin <= 0 && bounds.scaleMax >= 0
    ? 0
    : Math.min(Math.abs(bounds.scaleMin), Math.abs(bounds.scaleMax));
}

export function finiteBounds(bounds: FrameBounds): boolean {
  return (
    bounds.orientationValid &&
    [bounds.position, bounds.attributes, maxScale(bounds)].every(
      (value) => Number.isFinite(value) && value < 1e30,
    )
  );
}

/**
 * SPEC-0580 ANIM-R092. For each axis, M = max(1, |reference component|).
 * Translation on that axis is bounded by extent + 2*M, including rounding.
 * Dividing the usual absolute budget by M therefore leaves at most
 * 8u*(2*extent + 3) + error. Keep whichever proof is tighter.
 */
export function positionSafe(translation: number, extent: number, error = 0): boolean {
  if (!Number.isFinite(translation) || translation < 0 || extent < 0 || error < 0) return false;
  const terms = Math.min(translation + extent + 1, 2 * extent + 3);
  return 8 * 2 ** -24 * terms + error <= 1e-5;
}

/** Shared memoized, iterative DAG analysis; compile-time only. */
export class ProgramAnalysis {
  private readonly programs = new Map<FrameProgram, FrameBounds>();
  private readonly tracks = new Map<Track, FrameBounds>();

  bounds(output: FrameProgram): FrameBounds {
    const pending = [output];
    while (pending.length > 0) {
      const node = pending[pending.length - 1];
      if (node === undefined) break;
      if (this.programs.has(node)) {
        pending.pop();
        continue;
      }
      if (node.kind === 'constant') {
        this.programs.set(node, constantBounds(node.frame));
        pending.pop();
        continue;
      }
      const parent = this.programs.get(node.input);
      if (parent === undefined) {
        pending.push(node.input);
        continue;
      }
      let result: FrameBounds;
      if (node.kind === 'transform') {
        if (isQuaternionTransform(node.transform)) {
          // Any unit orientation preserves the radius used for descendant bounds.
          result = parent;
        } else {
          const { key, value, live } = node.transform;
          result = parent;
          if (key === 'x' || key === 'y' || key === 'z')
            result = {
              ...parent,
              position:
                parent.position +
                maxScale(parent) *
                  (live ? Math.max(Math.abs(live.min), Math.abs(live.max)) : Math.abs(value)),
            };
          else if (key === 's')
            result = {
              ...parent,
              scaleMin: Math.min(parent.scaleMin * value, parent.scaleMax * value),
              scaleMax: Math.max(parent.scaleMin * value, parent.scaleMax * value),
            };
          else if (['R', 'G', 'B', 'A', 'u', 'v', 'H', 'L'].includes(key))
            result = { ...parent, attributes: parent.attributes + Math.abs(value) };
        }
      } else {
        let target: FrameBounds;
        if (node.kind === 'fixed-track') target = constantBounds(node.frame);
        else {
          target = this.tracks.get(node.track) ?? trackBounds(node.track);
          this.tracks.set(node.track, target);
        }
        result = compose(parent, target);
      }
      // Nonfinite intermediate operations cannot be certified by a later reset.
      this.programs.set(
        node,
        finiteBounds(parent) ? result : { ...result, position: Number.POSITIVE_INFINITY },
      );
      pending.pop();
    }
    const result = this.programs.get(output);
    if (result === undefined) throw new Error('Unresolved program bounds');
    return result;
  }
}
