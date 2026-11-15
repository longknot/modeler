import {
  type GeometryBuffers,
  type GeometryDiagnostic,
  type GeometryResult,
  buildGeometry,
} from '../../../src/geometry/index.js';
import type { Command, CommandStream, Frame, Vec3, Vec4 } from '../../../src/ir/index.js';

export function frame(overrides: Partial<Frame> = {}): Frame {
  return {
    position: [0, 0, 0],
    orientation: [0, 0, 0, 1],
    scale: 1,
    color: [1, 1, 1, 1],
    weight: [0, 0, 0, 0],
    bone: 0,
    ...overrides,
  };
}

export function stream(...commands: Command[]): CommandStream {
  return { irVersion: 1, commands };
}

export function vertex(frameValue: Frame): Command {
  return { kind: 'vertex', frame: frameValue };
}

export function segment(from: Frame, to: Frame, command?: string): Command {
  return command === undefined
    ? { kind: 'segment', from, to }
    : { kind: 'segment', from, to, command };
}

export function ok(result: GeometryResult): GeometryBuffers {
  if (!result.ok) {
    throw new Error(`expected geometry success: ${result.diagnostics[0]?.code}`);
  }
  return result.buffers;
}

export function error(result: GeometryResult): GeometryDiagnostic {
  if (result.ok) throw new Error('expected geometry failure');
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error('expected a diagnostic');
  return diagnostic;
}

export function build(commands: CommandStream): GeometryBuffers {
  return ok(buildGeometry(commands));
}

export function vertexCount(buffers: GeometryBuffers): number {
  return buffers.bones.length;
}

export function position(buffers: GeometryBuffers, index: number): Vec3 {
  const offset = index * 4;
  return [
    buffers.positions[offset] ?? 0,
    buffers.positions[offset + 1] ?? 0,
    buffers.positions[offset + 2] ?? 0,
  ];
}

export function normal(buffers: GeometryBuffers, index: number): Vec3 {
  const offset = index * 3;
  return [
    buffers.normals[offset] ?? 0,
    buffers.normals[offset + 1] ?? 0,
    buffers.normals[offset + 2] ?? 0,
  ];
}

export function color(buffers: GeometryBuffers, index: number): Vec4 {
  const offset = index * 4;
  return [
    buffers.colors[offset] ?? 0,
    buffers.colors[offset + 1] ?? 0,
    buffers.colors[offset + 2] ?? 0,
    buffers.colors[offset + 3] ?? 0,
  ];
}

export function weight(buffers: GeometryBuffers, index: number): Vec4 {
  const offset = index * 4;
  return [
    buffers.weights[offset] ?? 0,
    buffers.weights[offset + 1] ?? 0,
    buffers.weights[offset + 2] ?? 0,
    buffers.weights[offset + 3] ?? 0,
  ];
}
