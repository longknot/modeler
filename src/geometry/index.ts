import type { CommandStream, Quat, Vec3, Vec4 } from '../ir/index.js';
import {
  EPSILON,
  addScaled,
  cross,
  length,
  lerp,
  lerpVec3,
  lerpVec4,
  normalize,
  normalizeQuat,
  rotateVector,
  smoothstep,
  subtract,
} from './math.js';
import type { GeometryBuffers, GeometryDiagnostic, GeometryResult } from './types.js';

export type { GeometryBuffers, GeometryDiagnostic, GeometryResult } from './types.js';
export { smoothstep } from './math.js';

export const BONE_CAP = 32;
export const SEGMENT_WIDTH = 1;
export const BLEND_STEPS = 8;
export const ZERO_LENGTH_EPSILON = EPSILON;

const STRAIGHT_COMMANDS: ReadonlySet<string> = new Set(['LINETO', 'SLINETO', 'ALINETO', 'AMOVETO']);

class GeometryFailure extends Error {
  readonly diagnostic: GeometryDiagnostic;

  constructor(diagnostic: GeometryDiagnostic) {
    super(diagnostic.message);
    this.name = 'GeometryFailure';
    this.diagnostic = diagnostic;
  }
}

function fail(code: string, message: string, commandIndex?: number): never {
  throw new GeometryFailure(
    commandIndex === undefined ? { code, message } : { code, message, commandIndex },
  );
}

interface BuildFrame {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone: number;
}

class Builder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly weights: number[] = [];
  private readonly bones: number[] = [];

  emit(
    position: Vec3,
    normal: Vec3,
    color: Vec4,
    weight: Vec4,
    bone: number,
    commandIndex: number,
  ): void {
    assertFloat32(position, commandIndex, 'position');
    assertFloat32(normal, commandIndex, 'normal');
    assertFloat32(color, commandIndex, 'colour');
    assertFloat32(weight, commandIndex, 'weight');
    this.positions.push(position[0], position[1], position[2], 1);
    this.normals.push(normal[0], normal[1], normal[2]);
    this.colors.push(color[0], color[1], color[2], color[3]);
    this.weights.push(weight[0], weight[1], weight[2], weight[3]);
    this.bones.push(bone);
  }

  finish(): GeometryBuffers {
    return {
      positions: Float32Array.from(this.positions),
      normals: Float32Array.from(this.normals),
      colors: Float32Array.from(this.colors),
      weights: Float32Array.from(this.weights),
      bones: Uint16Array.from(this.bones),
    };
  }
}

function assertFloat32(values: readonly number[], commandIndex: number, what: string): void {
  for (const value of values) {
    if (!Number.isFinite(Math.fround(value))) {
      fail('GEO-E003', `Non-finite ${what} in geometry`, commandIndex);
    }
  }
}

export function buildGeometry(stream: CommandStream): GeometryResult {
  try {
    return { ok: true, buffers: build(stream as unknown), diagnostics: [] };
  } catch (error) {
    if (error instanceof GeometryFailure) {
      return { ok: false, buffers: null, diagnostics: [error.diagnostic] };
    }
    return {
      ok: false,
      buffers: null,
      diagnostics: [
        {
          code: 'GEO-E001',
          message: error instanceof Error ? error.message : 'Invalid geometry input',
        },
      ],
    };
  }
}

function build(input: unknown): GeometryBuffers {
  const stream = asRecord(input, 'CommandStream');
  if (!Array.isArray(stream.commands)) {
    fail('GEO-E001', 'CommandStream.commands must be an array');
  }
  const commands = stream.commands as readonly unknown[];
  const builder = new Builder();
  commands.forEach((command, index) => {
    const record = asRecord(command, `commands[${index}]`);
    const kind = record.kind;
    if (kind === 'isosurface') return;
    if (kind === 'vertex') {
      const frame = readFrame(record.frame, index);
      emitVertex(builder, frame, index);
      return;
    }
    if (kind === 'segment') {
      const from = readFrame(record.from, index);
      const to = readFrame(record.to, index);
      emitSegment(builder, from, to, readSegmentCommand(record, index), index);
      return;
    }
    fail('GEO-E001', `Unknown command kind "${String(kind)}"`, index);
  });
  return builder.finish();
}

function emitVertex(builder: Builder, frame: BuildFrame, index: number): void {
  const orientation = normalizeQuat(frame.orientation);
  if (orientation === null) {
    fail('GEO-E003', 'Degenerate frame orientation', index);
  }
  const normal = normalize(rotateVector(orientation, [0, 0, 1]));
  if (normal === null) {
    fail('GEO-E003', 'Degenerate vertex normal', index);
  }
  builder.emit(frame.position, normal, frame.color, frame.weight, frame.bone, index);
}

type SegmentMode = 'straight' | 'blend';

function emitSegment(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  mode: SegmentMode,
  index: number,
): void {
  const delta = subtract(to.position, from.position);
  const distance = length(delta);
  if (!Number.isFinite(distance)) {
    fail('GEO-E003', 'Non-finite segment coordinate', index);
  }
  if (distance <= ZERO_LENGTH_EPSILON) return;

  const direction = normalize(delta);
  if (direction === null) {
    fail('GEO-E003', 'Degenerate segment direction', index);
  }
  const orientation = normalizeQuat(from.orientation);
  if (orientation === null) {
    fail('GEO-E003', 'Degenerate frame orientation', index);
  }

  let side = normalize(cross(rotateVector(orientation, [0, 0, 1]), direction));
  if (side === null) {
    side = normalize(cross(rotateVector(orientation, [1, 0, 0]), direction));
  }
  if (side === null) {
    fail('GEO-E003', 'Degenerate segment side vector', index);
  }
  const normal = normalize(cross(direction, side));
  if (normal === null) {
    fail('GEO-E003', 'Degenerate segment normal', index);
  }

  if (mode === 'blend') {
    emitBlend(builder, from, to, side, normal, index);
    return;
  }
  emitQuad(builder, from, to, side, normal, index);
}

function emitQuad(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  side: Vec3,
  normal: Vec3,
  index: number,
): void {
  const fromHalfWidth = 0.5 * SEGMENT_WIDTH * from.scale;
  const toHalfWidth = 0.5 * SEGMENT_WIDTH * to.scale;
  const aMinus = addScaled(from.position, side, -fromHalfWidth);
  const aPlus = addScaled(from.position, side, fromHalfWidth);
  const bMinus = addScaled(to.position, side, -toHalfWidth);
  const bPlus = addScaled(to.position, side, toHalfWidth);

  builder.emit(aMinus, normal, from.color, from.weight, from.bone, index);
  builder.emit(bMinus, normal, to.color, to.weight, to.bone, index);
  builder.emit(bPlus, normal, to.color, to.weight, to.bone, index);

  builder.emit(aMinus, normal, from.color, from.weight, from.bone, index);
  builder.emit(bPlus, normal, to.color, to.weight, to.bone, index);
  builder.emit(aPlus, normal, from.color, from.weight, from.bone, index);
}

function emitBlend(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  side: Vec3,
  normal: Vec3,
  index: number,
): void {
  for (let step = 0; step < BLEND_STEPS; step++) {
    const start = blendFrame(from, to, step / BLEND_STEPS);
    const end = blendFrame(from, to, (step + 1) / BLEND_STEPS);
    emitQuad(builder, start, end, side, normal, index);
  }
}

function blendFrame(from: BuildFrame, to: BuildFrame, t: number): BuildFrame {
  const eased = smoothstep(t);
  return {
    position: lerpVec3(from.position, to.position, eased),
    orientation: from.orientation,
    scale: lerp(from.scale, to.scale, eased),
    color: lerpVec4(from.color, to.color, eased),
    weight: lerpVec4(from.weight, to.weight, eased),
    bone: eased < 0.5 ? from.bone : to.bone,
  };
}

function readSegmentCommand(record: Record<string, unknown>, index: number): SegmentMode {
  const value = record.command;
  if (value === undefined) return 'straight';
  if (typeof value !== 'string') {
    fail('GEO-E001', 'segment.command must be a string', index);
  }
  const name = value.toUpperCase();
  if (name === 'BLENDTO') return 'blend';
  if (STRAIGHT_COMMANDS.has(name)) return 'straight';
  fail('GEO-E002', `Unknown segment command "${value}"`, index);
}

function readFrame(value: unknown, index: number): BuildFrame {
  const frame = asRecord(value, `commands[${index}].frame`);
  const bone = frame.bone === undefined ? 0 : readBone(frame.bone, index);
  return {
    position: readVec3(frame.position, index, 'position'),
    orientation: readQuat(frame.orientation, index),
    scale: readNumber(frame.scale, index, 'scale'),
    color: readVec4(frame.color, index, 'color'),
    weight: readVec4(frame.weight, index, 'weight'),
    bone,
  };
}

function readBone(value: unknown, index: number): number {
  if (typeof value !== 'number') {
    fail('GEO-E001', 'Frame.bone must be a number', index);
  }
  if (!Number.isInteger(value) || value < 0 || value >= BONE_CAP) {
    fail('GEO-E004', `Bone index ${value} is outside [0, ${BONE_CAP})`, index);
  }
  return value;
}

function readNumber(value: unknown, index: number, field: string): number {
  if (typeof value !== 'number') {
    fail('GEO-E001', `Frame.${field} must be a number`, index);
  }
  if (!Number.isFinite(value)) {
    fail('GEO-E003', `Non-finite frame ${field}`, index);
  }
  return value;
}

function readVec3(value: unknown, index: number, field: string): Vec3 {
  const array = readTuple(value, 3, index, field);
  return [
    readNumber(array[0], index, field),
    readNumber(array[1], index, field),
    readNumber(array[2], index, field),
  ];
}

function readVec4(value: unknown, index: number, field: string): Vec4 {
  const array = readTuple(value, 4, index, field);
  return [
    readNumber(array[0], index, field),
    readNumber(array[1], index, field),
    readNumber(array[2], index, field),
    readNumber(array[3], index, field),
  ];
}

function readQuat(value: unknown, index: number): Quat {
  return readVec4(value, index, 'orientation');
}

function readTuple(value: unknown, size: number, index: number, field: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length !== size) {
    fail('GEO-E001', `Frame.${field} must be an array of ${size} numbers`, index);
  }
  return value;
}

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail('GEO-E001', `${what} must be an object`);
  }
  return value as Record<string, unknown>;
}
