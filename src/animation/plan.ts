import { cameraFromSample, resolveCameraTarget, targetFromSample } from '../evaluator/camera.js';
import { rootFrame } from '../evaluator/frame.js';
import type { EvaluationRecording, NamedFrame } from '../evaluator/recording.js';
import type { GeometryBuffers, GeometryOptions } from '../geometry/index.js';
import type { CameraPose, CommandStream, Frame, Light, LiveValue, SceneDef } from '../ir/index.js';
import { ProgramAnalysis, finiteBounds, maxScale, minScale, trackBounds } from './analysis.js';
import { cameraTargetIsSafe } from './camera-proof.js';
import { IDENTITY_MATRIX, poseMatrix, preparePrograms, samplePrograms } from './program.js';
import type { FrameProgram } from './program.js';
import { localizeRigidGroups } from './rigid-groups.js';
import { sampleTrack } from './tracks.js';

export interface PlanSample {
  readonly anchors: readonly NamedFrame[];
  readonly parts?: readonly GeometryBuffers[];
  readonly bones: readonly Float32Array[];
  readonly lights: readonly Light[];
  readonly camera: CameraPose | null;
}

/** Private retained compiler output shared by all backends. Failure is diagnosed by the strict compiler. */
export interface AnimationPlan {
  readonly kind: 'uniform' | 'bones';
  sample(t: number, liveValues?: ReadonlyMap<string, LiveValue>): PlanSample;
}

export function createAnimationPlan(
  scene: SceneDef,
  stream: CommandStream,
  recording: EvaluationRecording,
  maxBones = 32,
  options: GeometryOptions = {},
): { readonly stream: CommandStream; readonly plan: AnimationPlan } | null {
  if (!recording.eligible || recording.hasDynamic) return null;
  const analysis = new ProgramAnalysis();
  const bindings = new Map<FrameProgram, number>();
  const outputs: FrameProgram[] = [];
  const bindingKinds: ('rigid' | 'pose')[] = [];
  const commands = [];
  const cutoff = scene.settings.minsize ?? 0;
  for (const guard of recording.guards) {
    const bounds = analysis.bounds(guard);
    if (!finiteBounds(bounds) || (minScale(bounds) <= cutoff && maxScale(bounds) > cutoff))
      return null;
  }
  const localized = localizeRigidGroups(
    stream,
    recording,
    analysis,
    (root) => {
      if (outputs.length >= maxBones - 1) return null;
      outputs.push(root);
      bindingKinds.push('rigid');
      return outputs.length;
    },
    options,
    scene.settings.rigidchecks,
  );
  if (localized === null) return null;
  for (const command of localized) {
    if (command.kind === 'segment') {
      commands.push(command);
      continue;
    }
    const program = recording.frames.get(command.frame);
    if (program === undefined) {
      commands.push(command);
      continue;
    }
    // Group-localized polygons/profiles have no remaining recorded frames.
    // Independently framed leaves retain their existing full-pose path.
    if (command.kind !== 'isosurface' && command.kind !== 'ball') return null;
    const bounds = analysis.bounds(program);
    if (
      !finiteBounds(bounds) ||
      bounds.attributesVary ||
      // The reference builder reverses reflected triangle winding. Preserve it
      // through CPU fallback rather than changing the retained vertex order.
      bounds.scaleMin <= 0 ||
      minScale(bounds) < 1e-8 ||
      maxScale(bounds) > 1e8
    )
      return null;
    const definition =
      command.kind === 'ball'
        ? undefined
        : [...scene.settings.isosurfaces].reverse().find((item) => item.name === command.name);
    const extent = Math.max(
      1,
      ...(definition?.properties.flatMap((property) =>
        property.kind === 'axis-range' ? [Math.abs(property.min), Math.abs(property.max)] : [],
      ) ?? []),
    );
    // Float32 palette/local storage followed by cancellation can exceed the
    // reference's absolute tolerance even when all values are finite. Bound
    // the sum of absolute terms, with headroom for coefficient, dot-product
    // and final-output rounding. Large-coordinate cases stay on the oracle.
    const absoluteTerms = bounds.position + maxScale(bounds) * extent * Math.sqrt(3);
    if (8 * 2 ** -24 * (absoluteTerms + 1) > 1e-5) return null;
    let bone = bindings.get(program);
    if (bone === undefined) {
      bone = outputs.length + 1;
      if (bone >= maxBones) return null;
      bindings.set(program, bone);
      outputs.push(program);
      bindingKinds.push('pose');
    }
    const local: Frame = {
      ...rootFrame(),
      ...(command.frame.material === undefined ? {} : { material: command.frame.material }),
      color: command.frame.color,
      weight: command.frame.weight,
      bone,
    };
    commands.push({ ...command, frame: local });
  }
  for (const light of recording.lights) if (!finiteBounds(analysis.bounds(light))) return null;
  for (const auxiliary of [recording.camera, recording.target]) {
    if (auxiliary === undefined) continue;
    const bounds = trackBounds(auxiliary.track);
    // A target contributes position only. Its unused orientation/attributes
    // cannot invalidate an otherwise fixed look-at or force mesh work.
    if (!Number.isFinite(bounds.position) || bounds.position >= 1e30) return null;
    if (auxiliary === recording.camera && !bounds.orientationValid) return null;
  }
  if (
    recording.camera !== undefined &&
    recording.target !== undefined &&
    !cameraTargetIsSafe(recording.camera.track, recording.target.track)
  )
    return null;
  const liveConnections = recording.liveConnections;
  const boneCount = outputs.length;
  outputs.push(...recording.lights);
  const cameraTrack = recording.camera;
  const targetTrack = recording.target;
  // Only an untargeted, single-key camera can use its pose program directly.
  // Multi-key interpolation and the look-at proof operate on complete tracks.
  const key = cameraTrack?.track.frames[0];
  const cameraProgram =
    key && cameraTrack?.track.frames.length === 1 && !cameraTrack.track.connections && !targetTrack
      ? recording.frames.get(key)
      : undefined;
  if (cameraProgram && !finiteBounds(analysis.bounds(cameraProgram))) return null;
  const cameraIndex = outputs.length;
  if (cameraProgram) outputs.push(cameraProgram);
  // Only varying poses need replay. Anchor programs never allocate bone slots.
  const anchors = recording.anchors;
  const moving: { index: number; output: number }[] = [];
  for (const [index, anchor] of anchors.entries()) {
    const program = recording.frames.get(anchor.frame);
    if (program) {
      moving.push({ index, output: outputs.length });
      outputs.push(program);
    }
  }
  const programs = preparePrograms(outputs);
  return {
    stream: { ...stream, commands },
    plan: {
      kind: boneCount === 0 ? 'uniform' : 'bones',
      sample(t, liveValues) {
        const frames = samplePrograms(programs, t, liveConnections, liveValues);
        const bones: Float32Array[] = [new Float32Array(IDENTITY_MATRIX)];
        for (let i = 0; i < boneCount; i++) {
          const frame = frames[i];
          if (frame !== undefined) {
            bones.push(poseMatrix(bindingKinds[i] === 'rigid' ? { ...frame, scale: 1 } : frame));
          }
        }
        const lights: Light[] = frames.slice(boneCount, cameraIndex).map((frame) => ({
          radius: Math.abs(frame.scale),
          position: [...frame.position],
          color: [frame.color[0], frame.color[1], frame.color[2]],
        }));
        const camera =
          cameraTrack === undefined
            ? null
            : cameraFromSample(
                cameraTrack.name,
                cameraProgram ? (frames[cameraIndex] as Frame) : sampleTrack(cameraTrack.track, t),
              );
        const target =
          targetTrack === undefined
            ? null
            : targetFromSample(targetTrack.name, sampleTrack(targetTrack.track, t));
        const poses = moving.length ? anchors.slice() : anchors;
        for (const { index, output } of moving) {
          const anchor = anchors[index];
          const frame = frames[output];
          if (anchor && frame) poses[index] = { ...anchor, frame };
        }
        return {
          anchors: poses,
          bones,
          lights,
          camera: camera === null || target === null ? camera : resolveCameraTarget(camera, target),
        };
      },
    },
  };
}
