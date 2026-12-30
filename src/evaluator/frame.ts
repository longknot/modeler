import type { FrameProgram } from '../animation/program.js';
import { type SampleClock, type Track, trackVaries } from '../animation/tracks.js';
import {
  type Frame,
  type Quat,
  type Shape,
  type ShapeItem,
  type Transform,
  type Vec3,
  type Vec4,
  isQuaternionTransform,
} from '../ir/types.js';
import { type MaterialPatch, mergeMaterials, validateMaterialPatch } from '../materials/index.js';
import { axisAngle, multiply, normalizeQuat, rotateVector } from '../math/quaternions.js';
import { fail } from './errors.js';

export interface MutableFrame {
  sharedRoot?: string;
  clock?: SampleClock;
  animationMode?: 'rigid' | 'dynamic' | undefined;
  material?: MaterialPatch | undefined;
  /** Private recording metadata; never serialized into a public Frame. */
  program?: FrameProgram | undefined;
  position: [number, number, number];
  orientation: [number, number, number, number];
  scale: number;
  color: [number, number, number, number];
  weight: [number, number, number, number];
}

export function rootFrame(): MutableFrame {
  return {
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    scale: 1,
    color: [0, 0, 0, 0],
    weight: [0, 0, 0, 0],
  };
}

export function cloneFrame(
  frame: Frame & {
    readonly sharedRoot?: string;
    readonly clock?: SampleClock;
    readonly program?: FrameProgram | undefined;
    readonly animationMode?: 'rigid' | 'dynamic' | undefined;
  },
): MutableFrame {
  const copy: MutableFrame = {
    position: [frame.position[0], frame.position[1], frame.position[2]],
    orientation: unitOrientation(frame.orientation),
    scale: frame.scale,
    color: [frame.color[0], frame.color[1], frame.color[2], frame.color[3]],
    weight: [frame.weight[0], frame.weight[1], frame.weight[2], frame.weight[3]],
  };
  if (frame.sharedRoot !== undefined) copy.sharedRoot = frame.sharedRoot;
  if (frame.clock) copy.clock = frame.clock;
  if (frame.program !== undefined) copy.program = frame.program;
  if (frame.animationMode !== undefined) copy.animationMode = frame.animationMode;
  if (frame.material !== undefined) copy.material = validateMaterialPatch(frame.material);
  return copy;
}

export function freezeFrame(frame: MutableFrame): Frame {
  return {
    ...(frame.material === undefined ? {} : { material: validateMaterialPatch(frame.material) }),
    position: [...frame.position] as unknown as Vec3,
    orientation: [...frame.orientation] as unknown as Quat,
    scale: frame.scale,
    color: [...frame.color] as unknown as Vec4,
    weight: [...frame.weight] as unknown as Vec4,
  };
}

export function applyTransform(frame: MutableFrame, transform: Transform): void {
  if (frame.program !== undefined || transform.live) {
    frame.program = {
      kind: 'transform',
      input: frame.program ?? { kind: 'constant', frame: freezeFrame(frame) },
      transform,
    };
  }
  if (isQuaternionTransform(transform)) applyRotation(frame, transform.value);
  else applyTransformValue(frame, transform.key, transform.value);
}

/** Quaternion operands are normalized at binding and live patch boundaries. */
export function applyRotation(frame: MutableFrame, rotation: Quat): void {
  frame.orientation = unitOrientation(multiply(unitOrientation(frame.orientation), rotation));
}

export function applyTransformValue(frame: MutableFrame, key: string, value: number): void {
  frame.orientation = unitOrientation(frame.orientation);
  switch (key) {
    case 'x':
      translate(frame, [value, 0, 0]);
      return;
    case 'y':
      translate(frame, [0, value, 0]);
      return;
    case 'z':
      translate(frame, [0, 0, value]);
      return;
    case 'rx':
      frame.orientation = unitOrientation(multiply(frame.orientation, axisAngle('x', value)));
      return;
    case 'ry':
      frame.orientation = unitOrientation(multiply(frame.orientation, axisAngle('y', value)));
      return;
    case 'rz':
      frame.orientation = unitOrientation(multiply(frame.orientation, axisAngle('z', value)));
      return;
    case 's':
      frame.scale *= value;
      return;
    case 'R':
      frame.color[0] += value;
      return;
    case 'G':
      frame.color[1] += value;
      return;
    case 'B':
      frame.color[2] += value;
      return;
    case 'A':
      frame.color[3] += value;
      return;
    case 'u':
      frame.weight[0] += value;
      return;
    case 'v':
      frame.weight[1] += value;
      return;
    case 'H':
      frame.weight[2] += value;
      return;
    case 'L':
      frame.weight[3] += value;
      return;
    default:
      return;
  }
}

export function unitOrientation(q: Quat): [number, number, number, number] {
  const orientation = normalizeQuat(q);
  if (!orientation) fail('ANIM-E004', 'Invalid frame orientation');
  return orientation;
}

function translate(frame: MutableFrame, local: Vec3): void {
  // applyTransformValue has already normalized the input.
  const offset = rotateVector(frame.orientation, [
    local[0] * frame.scale,
    local[1] * frame.scale,
    local[2] * frame.scale,
  ]);
  frame.position[0] += offset[0];
  frame.position[1] += offset[1];
  frame.position[2] += offset[2];
}

export function applyRepeatTransform(
  frame: MutableFrame,
  transform: Transform,
  total: number,
): void {
  if (total === 1) {
    applyTransform(frame, transform);
    return;
  }
  if (isQuaternionTransform(transform)) fail('PARAM-E005', 'Quaternion repeat increment');
  const value = transform.key === 's' ? transform.value ** (1 / total) : transform.value / total;
  applyTransform(frame, { ...transform, value });
}

export function applyTrackFrame(frame: MutableFrame, trackFrame: Frame, track?: Track): void {
  frame.orientation = unitOrientation(frame.orientation);
  const orientation = unitOrientation(trackFrame.orientation);
  if (track !== undefined && trackVaries(track)) {
    frame.program = {
      kind: 'track',
      input: frame.program ?? { kind: 'constant', frame: freezeFrame(frame) },
      track,
    };
  } else if (frame.program !== undefined) {
    frame.program = { kind: 'fixed-track', input: frame.program, frame: trackFrame };
  }
  const offset = rotateVector(frame.orientation, [
    trackFrame.position[0] * frame.scale,
    trackFrame.position[1] * frame.scale,
    trackFrame.position[2] * frame.scale,
  ]);
  frame.position[0] += offset[0];
  frame.position[1] += offset[1];
  frame.position[2] += offset[2];
  frame.orientation = unitOrientation(multiply(frame.orientation, orientation));
  frame.scale *= trackFrame.scale;
  for (let i = 0; i < 4; i++) {
    frame.color[i] = (frame.color[i] ?? 0) + (trackFrame.color[i] ?? 0);
    frame.weight[i] = (frame.weight[i] ?? 0) + (trackFrame.weight[i] ?? 0);
  }
}

export function applyBody(body: Shape | null, frame: MutableFrame): MutableFrame {
  const target = cloneFrame(frame);
  if (body === null) return target;
  for (const item of body.items) {
    if (item.kind === 'transform') applyTransform(target, item);
    if (item.kind === 'command' && item.name === 'MATERIAL') applyMaterial(target, item.material);
    else if (item.kind === 'repeat' || item.kind === 'command') {
      if (
        item.body &&
        shapeContains(item.body, (child) => child.kind === 'command' && child.name === 'MATERIAL')
      )
        fail('MAT-E004', 'Nested material execution in a transform-only body is unsupported');
    }
  }
  return target;
}

export function replaceFrame(frame: MutableFrame, source: MutableFrame): void {
  // Pose adoption (including continuation) leaves the lexical clock intact.
  frame.program = source.program;
  if (source.material === undefined) frame.material = undefined;
  else frame.material = validateMaterialPatch(source.material);
  frame.position[0] = source.position[0];
  frame.position[1] = source.position[1];
  frame.position[2] = source.position[2];
  frame.orientation[0] = source.orientation[0];
  frame.orientation[1] = source.orientation[1];
  frame.orientation[2] = source.orientation[2];
  frame.orientation[3] = source.orientation[3];
  frame.scale = source.scale;
  frame.color[0] = source.color[0];
  frame.color[1] = source.color[1];
  frame.color[2] = source.color[2];
  frame.color[3] = source.color[3];
  frame.weight[0] = source.weight[0];
  frame.weight[1] = source.weight[1];
  frame.weight[2] = source.weight[2];
  frame.weight[3] = source.weight[3];
}

export function applyMaterial(frame: MutableFrame, patch: unknown): void {
  try {
    frame.material = mergeMaterials(frame.material, validateMaterialPatch(patch));
  } catch (error) {
    fail('MAT-E002', error instanceof Error ? error.message : 'Invalid material patch');
  }
}

export function shapeContains(
  shape: Shape,
  matches: (item: ShapeItem) => boolean,
  seen = new Set<Shape>(),
): boolean {
  const pending = [shape];
  while (pending.length) {
    const next = pending.pop();
    if (!next || seen.has(next)) continue;
    seen.add(next);
    for (const item of next.items) {
      if (matches(item)) return true;
      if (item.kind === 'repeat') pending.push(item.body);
      else if (item.kind === 'command' && item.body) pending.push(item.body);
    }
  }
  return false;
}
