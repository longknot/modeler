import { applyTrackFrame, applyTransform, cloneFrame, freezeFrame } from '../evaluator/frame.js';
import type { EvaluationRecording } from '../evaluator/recording.js';
import type { GeometryOptions } from '../geometry/index.js';
import { buildGeometry } from '../geometry/index.js';
import type { Command, CommandStream, Frame, LineProfile, Settings, Vec3 } from '../ir/index.js';
import { normalizeQuat } from '../math/quaternions.js';
import { cross, dot, length, subtract } from '../math/vectors.js';
import {
  type ProgramAnalysis,
  finiteBounds,
  maxScale,
  minScale,
  positionSafe,
} from './analysis.js';
import { preparePrograms, samplePrograms } from './program.js';
import type { FrameProgram } from './program.js';
import { poseRange } from './tracks.js';

type MotionRoot = Extract<FrameProgram, { readonly kind: 'track' | 'transform' }>;

function motionRoot(node: FrameProgram): MotionRoot | null {
  return node.kind === 'track' || (node.kind === 'transform' && node.transform.live) ? node : null;
}
interface LocalFrame {
  readonly root: MotionRoot;
  readonly frame: Frame;
  readonly error: number;
  readonly normalError: number;
}

/** Compile-only proof/replay. No mesh data is captured by the sampled plan. */
class Groups {
  private readonly roots = new Map<FrameProgram, MotionRoot | null>();
  private readonly invariant = new Map<FrameProgram, boolean>();
  private readonly depths = new Map<FrameProgram, number>();
  private readonly anchors = new Map<MotionRoot, Frame>();
  private readonly locals = new Map<Frame, LocalFrame | null>();

  constructor(
    private readonly recording: EvaluationRecording,
    private readonly analysis: ProgramAnalysis,
  ) {}

  root(program: FrameProgram): MotionRoot | null {
    const pending: FrameProgram[] = [];
    let node = program;
    while (!this.roots.has(node) && node.kind !== 'constant' && !motionRoot(node)) {
      pending.push(node);
      node = node.input;
    }
    const root = this.roots.get(node) ?? motionRoot(node);
    this.roots.set(node, root);
    for (const item of pending) this.roots.set(item, root);
    return root;
  }

  private constantScale(output: FrameProgram): boolean {
    const pending: FrameProgram[] = [];
    let node = output;
    while (!this.invariant.has(node)) {
      pending.push(node);
      if (node.kind === 'constant') break;
      node = node.input;
    }
    for (const item of pending.reverse()) {
      let safe = item.kind === 'constant' || this.invariant.get(item.input) === true;
      if (item.kind === 'track') {
        const frames = poseRange(item.track);
        const first = frames[0];
        safe &&=
          first !== undefined && frames.every((frame) => Object.is(frame.scale, first.scale));
      }
      this.invariant.set(item, safe);
      this.depths.set(item, item.kind === 'constant' ? 0 : (this.depths.get(item.input) ?? 0) + 1);
    }
    return this.invariant.get(output) === true;
  }

  local(frame: Frame): LocalFrame | null {
    if (this.locals.has(frame)) return this.locals.get(frame) ?? null;
    const program = this.recording.frames.get(frame);
    if (!program) return null;
    const root = this.root(program);
    if (!root || !this.constantScale(program)) return null;
    const bounds = this.analysis.bounds(program);
    if (
      !finiteBounds(bounds) ||
      bounds.attributesVary ||
      bounds.scaleMin <= 0 ||
      minScale(bounds) < 1e-8 ||
      maxScale(bounds) > 1e8
    )
      return null;
    let anchor = this.anchors.get(root);
    if (!anchor) {
      anchor = samplePrograms(preparePrograms([root]), 0)[0];
      if (!anchor) return null;
      this.anchors.set(root, anchor);
    }
    const local = cloneFrame(anchor);
    local.position = [0, 0, 0];
    local.orientation = [0, 0, 0, 1];
    const suffix: FrameProgram[] = [];
    for (let node = program; node !== root; ) {
      if (node.kind === 'constant' || node.kind === 'track') return null;
      suffix.push(node);
      node = node.input;
    }
    for (const item of suffix.reverse()) {
      if (item.kind === 'transform') applyTransform(local, item.transform);
      else if (item.kind === 'fixed-track') applyTrackFrame(local, item.frame);
    }
    const result: LocalFrame = {
      root,
      frame: {
        ...freezeFrame(local),
        color: frame.color,
        weight: frame.weight,
        material: frame.material,
      },
      error:
        256 *
        Number.EPSILON *
        ((this.depths.get(program) ?? 0) + 1) *
        (bounds.position + length(local.position) + 1),
      normalError: 256 * Number.EPSILON * ((this.depths.get(program) ?? 0) + 1),
    };
    this.locals.set(frame, result);
    return result;
  }
}

function normalSafe(error: number): boolean {
  return 8 * Math.sqrt(3) * 2 ** -24 + 8 * error <= 1e-5;
}

function safeSweep(from: LocalFrame, to: LocalFrame, profile: LineProfile): boolean {
  if (profile.bevel?.edgecollapse) return false;
  const points = [...profile.points, ...(profile.contours?.flatMap((c) => c.points) ?? [])];
  if (!points.length || points.some((p) => p.position[2] !== 0)) return false;
  const delta = subtract(to.frame.position, from.frame.position);
  const distance = length(delta);
  const error = Math.max(from.error, to.error);
  if (distance <= Math.max(1e-5, 1e7 * error)) return false;
  const q = normalizeQuat(from.frame.orientation);
  if (!q) return false;
  if (profile.bevel && distance - 2 * profile.bevel.depth * from.frame.scale <= 1e7 * error)
    return false;
  return true;
}

/** Reject numeric branch boundaries, including tangent authored side normals. */
function conditioned(
  stream: CommandStream,
  inputError: number,
  normalError: number,
  anchorBound: number,
  rigidchecks: Settings['rigidchecks'],
): boolean {
  const result = buildGeometry(stream);
  if (!result.ok || result.buffers.positions.length === 0) return false;
  const { positions, normals } = result.buffers;
  let extent = 0;
  for (let i = 0; i < positions.length; i += 4) {
    extent = Math.max(
      extent,
      Math.abs(positions[i] ?? 0) +
        Math.abs(positions[i + 1] ?? 0) +
        Math.abs(positions[i + 2] ?? 0),
    );
  }
  const error = inputError * (1 + extent);
  if (!positionSafe(anchorBound, extent, error) || !normalSafe(normalError)) return false;
  // Relaxed mode only waives individual face margins, never the sweep or group bounds.
  if (rigidchecks === 'relaxed') return true;
  for (let i = 0; i < positions.length; i += 12) {
    const p = (offset: number): Vec3 => [
      positions[i + offset] ?? 0,
      positions[i + offset + 1] ?? 0,
      positions[i + offset + 2] ?? 0,
    ];
    const u = subtract(p(4), p(0));
    const v = subtract(p(8), p(0));
    const lengths = [length(u), length(v), length(subtract(p(8), p(4)))];
    const geometric = cross(u, v);
    const area = length(geometric);
    const n = (i / 4) * 3;
    const stored: Vec3 = [0, 1, 2].map(
      (axis) =>
        (normals[n + axis] ?? 0) + (normals[n + 3 + axis] ?? 0) + (normals[n + 6 + axis] ?? 0),
    ) as unknown as Vec3;
    const coordinate = Math.max(
      ...p(0).map(Math.abs),
      ...p(4).map(Math.abs),
      ...p(8).map(Math.abs),
    );
    const quantization = 2 ** -24 * coordinate;
    const floatCrossError =
      16 * quantization * ((lengths[0] ?? 0) + (lengths[1] ?? 0) + quantization);
    const norm = length(stored);
    const projection = Math.abs(dot(geometric, stored)) / norm;
    const crossError = 16 * error * ((lengths[0] ?? 0) + (lengths[1] ?? 0) + error);
    if (
      lengths.some((size) => size <= Math.max(1e-5, 1e7 * error)) ||
      norm < 1e-4 ||
      area <= 1e-8 ||
      area / ((lengths[0] ?? 0) * (lengths[1] ?? 0)) <= 1e-4 ||
      projection / area <= 1e-4 ||
      area <= 1024 * crossError + 8 * floatCrossError ||
      projection <=
        1024 * crossError +
          8 * floatCrossError +
          8 * area * ((16 * 2 ** -24 + 8 * normalError) / norm)
    )
      return false;
  }
  return true;
}

/** Null rejects an unproven retention plan; undefined roots mean static. */
export function localizeRigidGroups(
  stream: CommandStream,
  recording: EvaluationRecording,
  analysis: ProgramAnalysis,
  allocate: (root: FrameProgram) => number | null,
  options: GeometryOptions = {},
  rigidchecks: Settings['rigidchecks'] = 'relaxed',
): readonly Command[] | null {
  // Preserve the original uniform/leaf subset, including static vertex triples
  // interleaved with ribbons. Group-boundary checks apply only to the extension.
  const needsGroups = stream.commands.some((command) =>
    command.kind === 'vertex'
      ? recording.frames.has(command.frame)
      : command.kind === 'segment'
        ? recording.frames.has(command.from) || recording.frames.has(command.to)
        : recording.frames.has(command.frame),
  );
  if (!needsGroups) return stream.commands;
  const groups = new Groups(recording, analysis);
  const commands: Command[] = [];
  const paths = new Map<number, MotionRoot | null>();
  const segments = new Map<
    MotionRoot | number,
    { root: MotionRoot; commands: Command[]; error: number; normalError: number }
  >();
  const bindings = new Map<MotionRoot, number>();
  const binding = (root: MotionRoot): number | null => {
    const existing = bindings.get(root);
    if (existing !== undefined) return existing;
    const bone = allocate(root);
    if (bone !== null) bindings.set(root, bone);
    return bone;
  };
  let pending = 0;
  let triangleRoot: MotionRoot | null = null;
  for (const command of stream.commands) {
    if (command.kind !== 'vertex' && pending !== 0) return null;
    if (command.kind === 'vertex') {
      const animated = recording.frames.has(command.frame);
      const local = animated ? groups.local(command.frame) : null;
      if (animated && !local) return null;
      const root = local?.root ?? null;
      if (pending !== 0 && triangleRoot !== root) return null;
      triangleRoot = root;
      pending = (pending + 1) % 3;
      if (!local) {
        commands.push(command);
        continue;
      }
      const bone = binding(local.root);
      if (bone === null) return null;
      const anchor = analysis.bounds(local.root).position;
      if (
        !positionSafe(anchor, length(local.frame.position), local.error) ||
        !normalSafe(local.normalError)
      )
        return null;
      commands.push({ ...command, frame: { ...local.frame, bone } });
    } else if (command.kind === 'segment') {
      const fromAnimated = recording.frames.has(command.from);
      const toAnimated = recording.frames.has(command.to);
      const from = fromAnimated ? groups.local(command.from) : null;
      const to = toAnimated ? groups.local(command.to) : null;
      if ((fromAnimated && !from) || (toAnimated && !to) || from?.root !== to?.root) return null;
      const root = from?.root ?? null;
      if (command.path !== undefined) {
        if (paths.has(command.path) && paths.get(command.path) !== root) return null;
        paths.set(command.path, root);
      }
      if (!from || !to) {
        commands.push(command);
        continue;
      }
      const profile =
        command.profile === undefined ? stream.lineProfile : stream.lineProfiles?.[command.profile];
      if (command.command !== 'LINETO' || !profile || !safeSweep(from, to, profile)) return null;
      const anchor = analysis.bounds(from.root).position;
      if (
        !positionSafe(anchor, length(from.frame.position), from.error) ||
        !positionSafe(anchor, length(to.frame.position), to.error)
      )
        return null;
      const bone = binding(from.root);
      if (bone === null) return null;
      const localized: Command = {
        ...command,
        from: { ...from.frame, bone },
        to: { ...to.frame, bone },
      };
      commands.push(localized);
      const key = command.path ?? from.root;
      const entry = segments.get(key) ?? {
        root: from.root,
        commands: [],
        error: 0,
        normalError: 0,
      };
      entry.commands.push(localized);
      entry.error = Math.max(entry.error, from.error, to.error);
      entry.normalError = Math.max(entry.normalError, from.normalError, to.normalError);
      segments.set(key, entry);
    } else {
      const animated = recording.frames.has(command.frame);
      const local = animated ? groups.local(command.frame) : null;
      if (animated && !local) {
        if (command.kind === 'ball' || command.kind === 'isosurface') {
          commands.push(command);
          continue;
        }
        return null;
      }
      if (!local) commands.push(command);
      else {
        let extent = length(local.frame.position) + Math.sqrt(3) * Math.abs(local.frame.scale);
        if (command.kind !== 'ball') {
          const proof = buildGeometry(
            { ...stream, commands: [{ ...command, frame: local.frame }] },
            options,
          );
          if (!proof.ok) return null;
          extent = 0;
          for (let index = 0; index < proof.buffers.positions.length; index += 4) {
            extent = Math.max(
              extent,
              Math.abs(proof.buffers.positions[index] ?? 0) +
                Math.abs(proof.buffers.positions[index + 1] ?? 0) +
                Math.abs(proof.buffers.positions[index + 2] ?? 0),
            );
          }
        }
        if (
          !positionSafe(analysis.bounds(local.root).position, extent, local.error * (extent + 1)) ||
          !normalSafe(local.normalError)
        )
          return null;
        const bone = binding(local.root);
        if (bone === null) return null;
        commands.push({ ...command, frame: { ...local.frame, bone } });
      }
    }
  }
  if (pending !== 0) return null;
  for (const entry of segments.values()) {
    if (
      !conditioned(
        { ...stream, commands: entry.commands },
        entry.error,
        entry.normalError,
        analysis.bounds(entry.root).position,
        rigidchecks,
      )
    )
      return null;
  }
  return commands;
}
