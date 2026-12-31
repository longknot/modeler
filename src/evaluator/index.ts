import { resampleTrack } from '../animation/resample.js';
import { type TrackBuilder, appendSpline } from '../animation/spline.js';
import {
  type SampleClock,
  type Track,
  indexedFrame,
  inverseAttachment,
  inverseFrame,
  resolvedKeys,
  sampleTrack,
  trackVaries,
  validateLiveConnections,
} from '../animation/tracks.js';
import { createMulberry32 } from '../api/rng.js';
import { glyphProfilePoints } from '../fonts/profile.js';
import { createProfileClipper } from '../geometry/planar-booleans.js';
import { warpProfile } from '../geometry/rail-warp.js';
import { standaloneAnchor, withoutAnchors } from '../ir/anchors.js';
import type {
  CameraPose,
  Command,
  CommandInvocation,
  CommandStream,
  Frame,
  Light,
  LineProfile,
  LineProfilePoint,
  ProfileOperation,
  Repeat,
  Rule,
  RuleIterator,
  SceneDef,
  Shape,
  ShapeItem,
  Vec3,
} from '../ir/index.js';
import { MAX_PROFILE_DEPTH } from '../ir/types.js';
import { normalizeQuat, readQuaternion, rotateVector } from '../math/quaternions.js';
import { normalize } from '../math/vectors.js';
import { BezierSamples } from './bezier.js';
import { cameraFromSample, resolveCameraTarget, targetFromSample } from './camera.js';
import { EvalFailure, fail } from './errors.js';
import {
  applyBody,
  applyMaterial,
  applyRepeatTransform,
  applyTrackFrame,
  applyTransform,
  cloneFrame,
  freezeFrame,
  replaceFrame,
  rootFrame,
  shapeContains,
} from './frame.js';
import type { MutableFrame } from './frame.js';
import { ProjectionTargets, projectSite } from './projection.js';
import { EvaluationRecording } from './recording.js';
import { DEFAULT_LIMITS, type EvalLimits, type EvalOptions, type EvalResult } from './types.js';

export type {
  EvalDiagnostic,
  EvalLimits,
  EvalOptions,
  EvalResult,
  Rng,
} from './types.js';
export { DEFAULT_LIMITS } from './types.js';

const HASH_CELL = 100000;
const HASH_BUCKETS = 256;
const P1 = 73856093;
const P2 = 19349663;
const P3 = 83492791;

const DRAWABLES: ReadonlySet<string> = new Set([
  'BALL',
  'MESH',
  'VERTEX',
  'BEZIERTO',
  'LINETO',
  'SLINETO',
  'BLENDTO',
  'MOVETO',
  'ALINETO',
  'AMOVETO',
  'LIGHT',
  'CLOSE',
  'CAP',
  'BEVEL',
  'CONTOUR',
  'GLYPHS',
  'RAILWARP',
  'UVRECT',
  'FRAME',
  'NEWLINE',
  'PUSH',
  'POP',
  'RESET',
  'HASH',
  'FACENORMALS',
  'WORLDTRANSFORM',
  'SQRDIR',
  'DEBUG',
]);

const SELECTORS: ReadonlySet<string> = new Set([
  'sequential',
  'weight',
  'depth',
  'hash',
  'autohash',
]);

const DEFAULT_TRACK_RATE = 24;
const DEFAULT_MAXITER = 10000;
const TRACK_DEPTH_LIMIT = 1000;
const MAX_LIGHTS = 4;

interface Invocation {
  readonly anchor?: string | undefined;
  readonly name: string;
  readonly frame: MutableFrame;
  readonly depth: number;
}

interface BodyTask {
  readonly kind: 'body';
  readonly shape: Shape;
  readonly frame: MutableFrame;
  readonly depth: number;
  index: number;
}

type DfsTask = BodyTask | { readonly kind: 'invoke'; readonly invocation: Invocation };

export function evaluate(scene: SceneDef, options: EvalOptions): EvalResult {
  return evaluateScene(scene, options);
}

/** Internal compiler entry: public evaluate remains the unrecorded oracle. */
export function evaluateForAnimation(scene: SceneDef, options: EvalOptions) {
  const recording = new EvaluationRecording();
  return { result: evaluateScene(scene, options, recording), recording };
}

function evaluateScene(
  scene: SceneDef,
  inputOptions: EvalOptions,
  recording?: EvaluationRecording,
): EvalResult {
  try {
    const profiles = new ProfileContext(scene);
    const options = { ...inputOptions, fonts: { ...inputOptions.fonts } };
    const geometryState = new EvalState(scene, options, 'geometry', recording, profiles);
    const geometry = geometryState.run();
    const lights =
      scene.settings.lightRule === null || scene.settings.lightRule === undefined
        ? []
        : (new EvalState(scene, options, 'light', recording, profiles).run().lights ?? []);
    const camera =
      scene.settings.camerarule === null || scene.settings.camerarule === undefined
        ? null
        : new EvalState(scene, options, 'geometry', recording, profiles).runCamera();
    if (
      scene.settings.cameraTarget !== null &&
      scene.settings.cameraTarget !== undefined &&
      camera === null
    ) {
      fail('CAM-E002', 'cameratarget requires a camerarule');
    }
    const target =
      scene.settings.cameraTarget === null || scene.settings.cameraTarget === undefined
        ? null
        : new EvalState(scene, options, 'geometry', recording, profiles).runCameraTarget();
    const resolved =
      camera === null ? null : target === null ? camera : resolveCameraTarget(camera, target);
    const defaultProfileName = scene.settings.linerule;
    const resolve = profileResolver(profiles, (name) =>
      new EvalState(scene, options, 'profile', recording, profiles).runProfile(name),
    );
    const lineProfile = defaultProfileName == null ? null : resolve(defaultProfileName);
    const lineProfiles: Record<string, LineProfile> = {};
    for (const name of geometryState.lineProfileNames()) {
      if (name === defaultProfileName) continue;
      lineProfiles[name] = resolve(name);
    }
    for (const name of profiles.rigidProfiles) {
      if (profiles.varyingProfiles.has(name))
        fail(
          'ANIM-E003',
          `Animated profile "${name}" requires dynamic on its consuming geometry rule`,
          name,
        );
    }
    return {
      ok: true,
      stream: {
        ...geometry,
        ...solidInputs(scene, geometry.commands, options),
        lights,
        ...(resolved === null ? {} : { camera: resolved }),
        ...(lineProfile === null ? {} : { lineProfile }),
        ...(Object.keys(lineProfiles).length === 0 ? {} : { lineProfiles }),
      },
      diagnostics: [],
    };
  } catch (error) {
    if (error instanceof EvalFailure) {
      return { ok: false, stream: null, diagnostics: [error.diagnostic] };
    }
    return {
      ok: false,
      stream: null,
      diagnostics: [
        {
          code: 'EVAL-E008',
          message: error instanceof Error ? error.message : 'Invalid evaluation input',
        },
      ],
    };
  }
}

/** Start a private pass. Never populate the track table of a scene evaluation. */
export function isolatedTrack(scene: SceneDef, clause: RuleIterator, options: EvalOptions): Track {
  const state = new EvalState(scene, options);
  const source = state.clauseTrack(clause);
  validateLiveConnections(source);
  return clause.inverse ? inverseAttachment(source) : source;
}

export function isolatedGeometry(
  scene: SceneDef,
  name: string,
  options: EvalOptions,
): CommandStream {
  const result = evaluateScene(
    {
      ...scene,
      settings: {
        ...scene.settings,
        startshape: name,
        lightRule: null,
        camerarule: null,
        cameraTarget: null,
      },
    },
    options,
  );
  if (!result.ok)
    throw new EvalFailure(
      result.diagnostics[0] ?? { code: 'EVAL-E006', message: 'Invalid geometry source' },
    );
  return result.stream;
}

// Only materialize reachable leaves. A separate evaluation gives each
// source its own turtle, paths, seeded selectors and profile scope.
function solidInputs(scene: SceneDef, commands: readonly Command[], options: EvalOptions) {
  if (!scene.solidOperations?.length) return {};
  const needed = new Set<string>();
  for (const c of commands) if (c.kind === 'solid') needed.add(c.name);
  if (!needed.size) return {};
  const operations = [];
  for (let i = scene.solidOperations.length - 1; i >= 0; i--) {
    const op = scene.solidOperations[i];
    if (!op || !needed.delete(op.name)) continue;
    operations.push(op);
    for (const child of op.operands) needed.add(child);
  }
  const sources: { name: string; stream: CommandStream }[] = [];
  for (const name of needed) {
    const stream = isolatedGeometry({ ...scene, solidOperations: [] }, name, options);
    sources.push({ name, stream });
  }
  return { solidOperations: operations.reverse(), solidSources: sources };
}

function profileResolver(profiles: ProfileContext, source: (name: string) => LineProfile) {
  if (!profiles.operations) return source;
  const operations = profiles.operations;
  const cache = new Map<string, LineProfile>();
  const combine = createProfileClipper();
  function resolve(name: string, depth = 0): LineProfile {
    const previous = cache.get(name);
    if (previous) return previous;
    const operation = operations.get(name);
    if (!operation) {
      const value = source(name);
      cache.set(name, value);
      return value;
    }
    if (depth >= MAX_PROFILE_DEPTH) fail('EVAL-E008', 'Invalid Boolean dependency depth', name);
    const operands = operation.operands.map((child) => resolve(child, depth + 1));
    if (operation.operands.some((child) => profiles.varyingProfiles.has(child)))
      profiles.varyingProfiles.add(name);
    try {
      const value = combine(operation.op, operands);
      cache.set(name, value);
      return value;
    } catch (error) {
      fail('GEO-E005', error instanceof Error ? error.message : 'Invalid Boolean profile', name);
    }
  }
  return resolve;
}

// Shared by the geometry, camera, light and profile passes of one evaluation.
function hasContinuations(scene: SceneDef) {
  const seen = new Set<Shape>();
  const marked = (item: ShapeItem) => item.kind !== 'transform' && !!item.continuation;
  return scene.rules.some((rule) => shapeContains(rule.body, marked, seen));
}

class ProfileContext {
  needsContinuation?: boolean;
  readonly operations: ReadonlyMap<string, ProfileOperation> | undefined;
  readonly solids?: ReadonlySet<string>;
  constructor(scene: SceneDef) {
    if (scene.solidOperations?.length)
      this.solids = new Set(scene.solidOperations.map((op) => op.name));
    if (scene.profileOperations?.length)
      this.operations = new Map(scene.profileOperations.map((op) => [op.name, op]));
  }
  readonly rigidProfiles = new Set<string>();
  readonly varyingProfiles = new Set<string>();
}
class EvalState {
  private readonly scene: SceneDef;
  private readonly options: EvalOptions;
  private projectionTargets?: ProjectionTargets;
  private readonly mode: 'geometry' | 'light' | 'profile';
  private readonly limits: EvalLimits;
  private readonly sweepEligibility = new Map<Rule, Rule | null>();
  private readonly groups = new Map<string, readonly Rule[]>();
  private readonly selectors = new Map<string, string>();
  private readonly isosurfaces = new Set<string>();
  private readonly commands: Command[] = [];
  private readonly lights: Light[] = [];
  private profileBevel: LineProfile['bevel'] = undefined;
  private curves?: BezierSamples;
  private profilePoints: LineProfilePoint[] = [];
  private profileContours: { points: LineProfilePoint[]; closed: boolean }[] = [];
  private inContour = false;
  private lastFrame: MutableFrame | null = null;
  private readonly needsContinuation: boolean;
  private sequenceDepth = 0;
  private warpMode: 'rail' | 'body' | null = null;
  private uvrect: readonly [number, number, number, number] | null = null;
  private hasGlyphs = false;
  private readonly usedProfiles = new Set<string>();
  private profileClosed = false;
  private profileCap = false;
  private readonly sequentialCursors = new Map<string, number>();
  private readonly hashEntries = new Map<number, Map<string, number>>();
  private readonly savedFrames: MutableFrame[] = [];
  private readonly queue: Invocation[] = [];
  private readonly tracks = new Map<string, Track>();
  private readonly resampled = new Map<Track, Map<number, Track>>();
  private readonly clauseTracks = new Map<RuleIterator, Track>();
  private readonly clockTracks = new Map<Track, Map<string, Track>>();
  private readonly inverseTracks = new Map<Track, Track>();
  private readonly collectingTracks = new Set<string>();
  private readonly maxiter: number;
  private readonly pathIdsEnabled: boolean;
  private pathId = 0;
  private profileName: string | undefined;
  private additiveEndpoint: Frame | null = null;
  private frontier = 0;

  constructor(
    scene: SceneDef,
    options: EvalOptions,
    mode: 'geometry' | 'light' | 'profile' = 'geometry',
    private readonly recording?: EvaluationRecording,
    private readonly profiles = new ProfileContext(scene),
  ) {
    validateOptions(options);
    validateScene(scene);
    this.scene = scene;
    this.options = options;
    this.mode = mode;
    this.maxiter =
      typeof scene.settings.maxiter === 'number' && Number.isInteger(scene.settings.maxiter)
        ? scene.settings.maxiter
        : DEFAULT_MAXITER;
    this.limits = {
      depth: options.limits?.depth ?? DEFAULT_LIMITS.depth,
      stack: options.limits?.stack ?? DEFAULT_LIMITS.stack,
    };
    validateMode(scene.settings.evalmode);
    validateWrapMode(scene.settings.wrapmode);
    for (const rule of scene.rules) {
      const group = this.groups.get(rule.name);
      if (group === undefined) {
        this.groups.set(rule.name, [rule]);
      } else {
        (group as Rule[]).push(rule);
      }
    }
    for (const selector of scene.selectors) {
      this.selectors.set(selector.name, selector.strategy);
    }
    for (const isosurface of scene.settings.isosurfaces) {
      if (typeof isosurface === 'object' && isosurface !== null) {
        const name = (isosurface as { name?: unknown }).name;
        if (typeof name === 'string') this.isosurfaces.add(name);
      }
    }
    // Only continuation markers can consume the last frame. Check nested
    // bodies as well as rule entries, including track and repeat commands.
    this.needsContinuation = profiles.needsContinuation ??= hasContinuations(scene);
    this.pathIdsEnabled =
      mode === 'geometry' &&
      ((scene.settings.linerule !== null && scene.settings.linerule !== undefined) ||
        sceneUsesProfileSelectors(scene, this.groups));
  }

  private freeze(frame: MutableFrame): Frame {
    return this.recording?.freeze(frame) ?? freezeFrame(frame);
  }

  lineProfileNames(): readonly string[] {
    return [...this.usedProfiles];
  }

  runCamera(): CameraPose | null {
    const name = this.scene.settings.camerarule;
    if (name === null || name === undefined) return null;
    if (!this.groups.has(name)) fail('EVAL-E009', `Unknown camerarule "${name}"`, name);
    this.options.rng.reset(this.options.seed);
    const sample = this.sampleTrack(name, this.options.t, true);
    const track = this.tracks.get(name);
    if (this.recording !== undefined && track !== undefined)
      this.recording.camera = { name, track };
    return cameraFromSample(name, sample);
  }

  // Single-frame cameras retain their transform program. Other uses of
  // the same rule still have to pass the ordinary track/profile checks.
  private isLiveCamera(name: string): boolean {
    const group = this.groups.get(name);
    const rule = group?.[0];
    if (
      !rule ||
      group?.length !== 1 ||
      rule.iterators.length ||
      rule.cyclic ||
      rule.splineTimes ||
      this.scene.settings.cameraTarget
    )
      return false;
    const items = withoutAnchors(rule.body.items);
    const frame = items.at(-1);
    return (
      frame?.kind === 'command' &&
      frame.name.toUpperCase() === 'FRAME' &&
      !this.groups.has(frame.name) &&
      !frame.continuation &&
      !frame.sample &&
      items.slice(0, -1).every((item) => item.kind === 'transform') &&
      (frame.body?.items.every((item) => item.kind === 'transform') ?? true)
    );
  }

  private checkDefinitionContext(name: string, liveCamera = false): void {
    const visited = new Set<string>();
    const pending = [name];
    while (pending.length) {
      const next = pending.pop();
      if (next === undefined || visited.has(next)) continue;
      visited.add(next);
      const shapes = (this.groups.get(next) ?? []).map((rule) => rule.body);
      while (shapes.length) {
        const shape = shapes.pop();
        if (!shape) continue;
        for (const item of shape.items) {
          if (item.kind === 'transform' && item.live && !liveCamera)
            fail(
              'PARAM-E005',
              `Live parameter "${item.live.name}" cannot drive track or profile definitions`,
              name,
            );
          if (item.kind === 'repeat') shapes.push(item.body);
          if (item.kind === 'command') {
            if (standaloneAnchor(item)) continue;
            if (
              this.mode !== 'profile' &&
              ['CONTOUR', 'GLYPHS', 'RAILWARP', 'UVRECT'].includes(item.name.toUpperCase()) &&
              !this.groups.has(item.name)
            )
              continue;
            if (!item.sample && item.name === 'MATERIAL')
              fail('MAT-E004', 'Material authoring is deferred in track/profile definitions', name);
            if (item.rails) pending.push(item.rails.lower, item.rails.upper);
            if (item.body) shapes.push(item.body);
            if (this.groups.has(item.name)) pending.push(item.name);
          }
        }
      }
    }
  }

  runProfile(name: string): LineProfile {
    this.profileName = name;
    this.checkDefinitionContext(name);
    if (!this.groups.has(name)) fail('EVAL-E009', `Unknown linerule "${name}"`, name);
    this.options.rng.reset(this.options.seed);
    this.schedule({ name, frame: rootFrame(), depth: 0 });
    if ((this.scene.settings.evalmode ?? 'dfs') === 'bfs') this.drainQueue();
    this.curves?.finish(this.profilePoints, this.profileClosed, false);
    if (
      this.profileCap &&
      !this.hasGlyphs &&
      this.profileContours.length === 0 &&
      !this.profileClosed
    ) {
      fail('GEO-E005', 'CAP requires a closed line profile', name);
    }
    if (
      this.profileBevel &&
      (!this.profileCap ||
        (this.profileContours.length || this.hasGlyphs
          ? this.profilePoints.length > 0 ||
            this.profileContours.length === 0 ||
            this.profileContours.some((c) => !c.closed)
          : !this.profileClosed))
    )
      fail('GEO-E005', 'BEVEL requires closed capped contours');
    return {
      ...(this.profileBevel ? { bevel: this.profileBevel } : {}),
      ...(this.profileContours.length || this.hasGlyphs ? { contours: this.profileContours } : {}),
      points: this.profilePoints,
      closed: this.profileClosed,
      cap: this.profileCap && (!this.hasGlyphs || this.profileContours.length > 0),
    };
  }

  runCameraTarget(): Vec3 {
    const name = this.scene.settings.cameraTarget;
    if (name === null || name === undefined) {
      fail('CAM-E002', 'cameratarget is not configured');
    }
    if (!this.groups.has(name)) fail('EVAL-E009', `Unknown cameratarget "${name}"`, name);
    this.options.rng.reset(this.options.seed);
    const sample = this.sampleTrack(name, this.options.t);
    const track = this.tracks.get(name);
    if (this.recording !== undefined && track !== undefined)
      this.recording.target = { name, track };
    return targetFromSample(name, sample);
  }

  run() {
    const lightMode = this.mode === 'light';
    const startshape = lightMode ? this.scene.settings.lightRule : this.scene.settings.startshape;
    if (startshape === null || startshape === undefined) {
      if (lightMode) return { irVersion: 1 as const, commands: [], lights: [] };
      fail('EVAL-E001', 'Missing startshape');
    }
    if (this.profiles.solids?.has(startshape)) {
      this.emitSolid(startshape, rootFrame());
      return { irVersion: 1 as const, commands: this.commands, lights: this.lights };
    }
    if (!this.groups.has(startshape)) {
      if (lightMode) fail('EVAL-E009', `Unknown lightrule "${startshape}"`, startshape);
      fail('EVAL-E001', `Unknown startshape "${startshape}"`, startshape);
    }

    this.options.rng.reset(this.options.seed);
    const mode = this.scene.settings.evalmode ?? 'dfs';
    this.schedule({ name: startshape, frame: rootFrame(), depth: 0 });
    if (mode === 'bfs') this.drainQueue();

    return {
      irVersion: 1 as const,
      commands: this.commands,
      lights: this.lights,
    };
  }

  private schedule(invocation: Invocation): void {
    if (this.pruned(invocation)) return;
    this.checkInvocation(invocation);
    this.enterFrontier(invocation.name);
    if (
      this.scene.settings.evalmode === 'bfs' &&
      !this.inContour &&
      this.warpMode === null &&
      this.sequenceDepth === 0
    ) {
      this.queue.push(invocation);
      return;
    }
    this.runDfs(invocation);
  }

  private enterFrontier(rule: string): void {
    this.frontier++;
    if (this.frontier > this.limits.stack) {
      fail('EVAL-E003', `Stack limit exceeded in rule "${rule}"`, rule);
    }
  }

  private drainQueue(): void {
    while (this.queue.length > 0) {
      const invocation = this.queue.shift();
      if (invocation === undefined) break;
      this.execute(invocation);
    }
  }

  private execute(invocation: Invocation): void {
    try {
      this.checkInvocation(invocation);
      const rule = this.selectRule(invocation);
      if (rule !== null) {
        if (rule.iterators.length > 0) {
          this.executeRuleWithIterators(rule, invocation.frame, invocation.depth);
        } else {
          this.executeShape(rule.body, invocation.frame, invocation.depth);
        }
      }
    } finally {
      this.frontier--;
    }
  }

  private runDfs(root: Invocation): void {
    const tasks: DfsTask[] = [{ kind: 'invoke', invocation: root }];
    this.sequenceDepth++;
    try {
      while (tasks.length > 0) {
        const task = tasks.pop();
        if (task === undefined) break;
        if (task.kind === 'invoke') {
          this.startDfsInvocation(task.invocation, tasks);
        } else {
          this.stepDfsBody(task, tasks);
        }
      }
    } finally {
      this.sequenceDepth--;
    }
  }

  private startDfsInvocation(invocation: Invocation, tasks: DfsTask[]): void {
    this.remember(invocation.frame);
    this.checkInvocation(invocation);
    const rule = this.selectRule(invocation);
    if (rule === null) {
      this.frontier--;
      return;
    }
    if (rule.iterators.length > 0) {
      this.executeRuleWithIterators(rule, invocation.frame, invocation.depth);
      this.frontier--;
      return;
    }
    tasks.push({
      kind: 'body',
      shape: rule.body,
      frame: invocation.frame,
      depth: invocation.depth,
      index: 0,
    });
  }

  private stepDfsBody(task: BodyTask, tasks: DfsTask[]): void {
    const item = task.shape.items[task.index];
    if (item === undefined) {
      this.frontier--;
      return;
    }
    if (item.kind === 'command' && standaloneAnchor(item)) {
      this.commandTarget(item, task.frame);
      task.index++;
      tasks.push(task);
      return;
    }
    this.adoptContinuation(item, task.frame);
    if (item.kind === 'transform') {
      applyTransform(task.frame, item);
      this.remember(task.frame);
      task.index++;
      tasks.push(task);
      return;
    }

    if (item.kind === 'repeat') {
      const next = this.executeRepeat(item, task.frame, task.depth);
      replaceFrame(task.frame, next);
      task.index++;
      tasks.push(task);
      return;
    }

    if (item.sample || this.groups.has(item.name)) {
      const target = this.invocationFrame(item, task.frame);
      this.remember(target);
      task.index++;
      tasks.push(task);
      if (this.pruned({ name: item.name, frame: target, depth: task.depth + 1 })) return;
      this.enterFrontier(item.name);
      tasks.push({
        kind: 'invoke',
        invocation: { name: item.name, frame: target, depth: task.depth + 1, anchor: item.anchor },
      });
      return;
    }
    this.executeCommand(item, task.frame, task.depth);
    this.remember(task.frame);
    task.index++;
    tasks.push(task);
  }

  private executeRuleWithIterators(rule: Rule, frame: MutableFrame, depth: number): void {
    this.expandIteratorClauses(rule, 0, frame, depth, null);
  }

  private expandIteratorClauses(
    rule: Rule,
    index: number,
    frame: MutableFrame,
    depth: number,
    frameIndex: number | null,
  ): void {
    const clause = rule.iterators[index];
    if (clause === undefined) {
      this.executeShape(rule.body, frame, depth);
      return;
    }
    if (!this.groups.has(clause.name)) {
      fail('EVAL-E006', `Unknown track rule "${clause.name}"`, clause.name);
    }
    if (clause.mode === 'attach') {
      const next = cloneFrame(frame);
      const { sampled, track } = this.attachment(clause, frameIndex, frame.clock);
      if (sampled !== null) {
        if (this.recording && this.mode === 'geometry' && track && trackVaries(track))
          this.recording.timeDependentGeometry = true;
        applyTrackFrame(next, sampled, this.recording === undefined ? undefined : track);
      }
      this.expandIteratorClauses(rule, index + 1, next, depth, frameIndex);
      return;
    }

    const projection = clause.projection;
    const surface = projection && this.projectionSurface(projection.target, frame);
    const track = this.clauseTrack(clause);
    for (let i = 0; i < track.frames.length; i++) {
      const sampled = indexedFrame(track, i);
      if (!sampled) break;
      const next = cloneFrame(frame);
      applyTrackFrame(
        next,
        clause.inverse && !clause.connections ? inverseFrame(sampled) : sampled,
      );
      if (projection && surface && !projectSite(next, surface, projection)) continue;
      this.expandIteratorClauses(rule, index + 1, next, depth, i);
    }
  }

  private projectionSurface(target: string, frame: MutableFrame) {
    if (frame.program && frame.animationMode !== 'dynamic')
      fail('ANIM-E005', 'Moving projection sites require dynamic geometry', target);
    this.projectionTargets ??=
      this.options.projections ??
      new ProjectionTargets({ isosurfaces: this.scene.settings.isosurfaces });
    return this.projectionTargets.resolve(target, () =>
      isolatedGeometry(this.scene, target, {
        ...this.options,
        t: 0,
        rng: createMulberry32(),
        projections: null,
      }),
    );
  }

  private executeRepeat(repeat: Repeat, input: MutableFrame, depth: number): MutableFrame {
    if (repeat.iterations > this.maxiter) {
      fail('EVAL-E011', `Repeat count ${repeat.iterations} exceeds maxiter ${this.maxiter}`);
    }
    let frame = cloneFrame(input);
    if (repeat.includeZero) {
      frame = this.executeShape(repeat.body, frame, depth);
    }
    for (let i = 0; i < repeat.iterations; i++) {
      const first = repeat.body.items[0];
      if (
        (i > 0 || repeat.includeZero) &&
        first &&
        first.kind !== 'transform' &&
        first.continuation &&
        this.lastFrame
      )
        replaceFrame(frame, this.lastFrame);
      for (const transform of repeat.transforms) {
        applyRepeatTransform(frame, transform, repeat.total);
      }
      frame = this.executeShape(repeat.body, frame, depth);
    }
    return frame;
  }

  private iteratorSource(clause: Pick<RuleIterator, 'name' | 'intervals'>): Track {
    const source = this.collectTrack(clause.name);
    const count = clause.intervals;
    if (count === undefined) return source;
    let variants = this.resampled.get(source);
    if (!variants) {
      variants = new Map();
      this.resampled.set(source, variants);
    }
    let track = variants.get(count);
    if (!track) {
      track = resampleTrack(source, count, this.maxiter);
      variants.set(count, track);
    }
    return track;
  }

  clauseTrack(clause: RuleIterator): Track {
    const cached = this.clauseTracks.get(clause);
    if (cached) return cached;
    const source = this.iteratorSource(clause);
    if (!clause.connections) {
      if (!clause.component) return source;
      const selected = { ...source, component: clause.component };
      this.clauseTracks.set(clause, selected);
      return selected;
    }
    const connections = [...(source.connections ?? [])];
    for (const [index, link] of clause.connections.entries()) {
      // Guides use their complete indexed polyline, including a resampled
      // return key. Inversion is per key, never a timed attachment.
      const guide = this.iteratorSource(link);
      const frames = resolvedKeys(
        link.component || link.inverse
          ? {
              ...guide,
              ...(link.component && { component: link.component }),
              ...(link.inverse && { inverse: true }),
            }
          : guide,
      );
      connections.push({
        name: link.name,
        radius: link.radius,
        guide: frames,
        // The source may already contain links. Only the first new link
        // consumes this clause's selected (and optionally inverted) pose.
        ...(index === 0 && clause.component ? { inputComponent: clause.component } : {}),
        invertInput: index === 0 && !!clause.inverse,
      });
    }
    const result = {
      frames: source.frames,
      rate: source.rate,
      connections,
      ...(source.omitClosingSite && { omitClosingSite: source.omitClosingSite }),
      ...(source.cyclic && { cyclic: source.cyclic }),
    };
    this.clauseTracks.set(clause, result);
    return result;
  }

  private collectTrack(name: string, camera = false): Track {
    this.checkDefinitionContext(name, camera && this.isLiveCamera(name));
    const cached = this.tracks.get(name);
    if (cached !== undefined) return cached;
    if (!this.groups.has(name)) fail('EVAL-E006', `Unknown track rule "${name}"`, name);
    if (this.collectingTracks.size > Math.min(this.limits.depth, TRACK_DEPTH_LIMIT))
      fail('EVAL-E003', 'Track depth limit exceeded', name);
    if (this.collectingTracks.has(name)) {
      fail('EVAL-E003', `Recursive track "${name}"`, name);
    }

    const savedLastFrame = this.lastFrame;
    this.collectingTracks.add(name);
    try {
      const selected = this.selectRule({ name, frame: rootFrame(), depth: 0 });
      if (selected === null) {
        const empty: Track = {
          frames: [],
          rate: this.trackRate(null),
        };
        this.tracks.set(name, empty);
        return empty;
      }

      // Forward live constraints and plain resamplings without baking the
      // solved positions or losing the closing interval of a loop.
      const [driver] = selected.iterators;
      const trackItems = withoutAnchors(selected.body.items);
      const [item] = trackItems;
      if (
        selected.iterators.length === 1 &&
        driver?.mode === 'iterate' &&
        (driver.connections ||
          (driver.intervals !== undefined && !driver.inverse && !driver.component)) &&
        trackItems.length === 1 &&
        item?.kind === 'command' &&
        !item.sample &&
        item.name.toUpperCase() === 'FRAME' &&
        !item.continuation &&
        item.body?.items.length === 0
      ) {
        const source = this.clauseTrack(driver);
        const track = {
          ...source,
          rate: selected.fps ?? source.rate,
          ...(selected.cyclic && { cyclic: selected.cyclic }),
        };
        this.tracks.set(name, track);
        return track;
      }
      const rate = this.trackRate(selected);
      const frames: Frame[] = [];
      this.collectTrackRule(selected, rootFrame(), 0, { frames, rate });
      const track: Track = { frames, rate, ...(selected.cyclic && { cyclic: selected.cyclic }) };
      this.tracks.set(name, track);
      return track;
    } finally {
      this.collectingTracks.delete(name);
      this.lastFrame = savedLastFrame;
    }
  }

  private collectTrackRule(
    rule: Rule,
    input: MutableFrame,
    depth: number,
    output: TrackBuilder,
  ): MutableFrame {
    if (depth > Math.min(this.limits.depth, TRACK_DEPTH_LIMIT)) {
      fail('EVAL-E003', `Depth limit exceeded in track rule "${rule.name}"`, rule.name);
    }
    if (rule.splineTimes !== undefined) {
      appendSpline(output, rule.splineTimes, this.maxiter, (index) => {
        const key = rule.body.items[index];
        if (key?.kind !== 'command') fail('EVAL-E008', 'Invalid spline frame', rule.name);
        return freezeFrame(applyBody(key.body, input));
      });
      return input;
    }
    if (rule.iterators.length === 0) {
      return this.collectTrackShape(rule.body, input, depth, output);
    }
    return this.collectTrackIterators(rule, 0, input, depth, output, null);
  }

  private collectTrackIterators(
    rule: Rule,
    index: number,
    frame: MutableFrame,
    depth: number,
    output: TrackBuilder,
    frameIndex: number | null,
  ): MutableFrame {
    const clause = rule.iterators[index];
    if (clause === undefined) {
      return this.collectTrackShape(rule.body, frame, depth, output);
    }
    if (!this.groups.has(clause.name)) {
      fail('EVAL-E006', `Unknown track rule "${clause.name}"`, clause.name);
    }
    if (clause.mode === 'attach') {
      const next = cloneFrame(frame);
      const { sampled, track } = this.attachment(clause, frameIndex, frame.clock);
      if (sampled !== null) {
        // Generating keyframes from a time-driven nested attachment is not a cached track.
        if (this.recording !== undefined && track !== undefined && trackVaries(track))
          this.recording.eligible = false;
        // A camera's local FRAME can ride a cached driver. Preserve its
        // operations so the retained plan can replay the offset after sampling.
        const camera = this.scene.settings.camerarule;
        const recordPose =
          this.recording !== undefined && camera && this.collectingTracks.has(camera);
        applyTrackFrame(next, sampled, recordPose ? track : undefined);
      }
      return this.collectTrackIterators(rule, index + 1, next, depth, output, frameIndex);
    }

    const track = this.clauseTrack(clause);
    for (let i = 0; i < track.frames.length; i++) {
      const sampled = indexedFrame(track, i);
      if (!sampled) break;
      const next = cloneFrame(frame);
      applyTrackFrame(
        next,
        clause.inverse && !clause.connections ? inverseFrame(sampled) : sampled,
      );
      this.collectTrackIterators(rule, index + 1, next, depth, output, i);
    }
    return frame;
  }

  private trackRate(rule: Rule | null): number {
    const rate = rule?.fps ?? this.scene.settings.fps ?? DEFAULT_TRACK_RATE;
    if (!Number.isFinite(rate) || rate <= 0) {
      fail('EVAL-E008', `Invalid track rate ${String(rate)}`, rule?.name);
    }
    return rate;
  }

  private collectTrackShape(
    shape: Shape,
    input: MutableFrame,
    depth: number,
    output: TrackBuilder,
  ): MutableFrame {
    let frame = cloneFrame(input);
    this.remember(frame);
    for (const item of shape.items) {
      if (output.frames.length >= this.maxiter) return frame;
      if (item.kind === 'command' && standaloneAnchor(item)) continue;
      this.adoptContinuation(item, frame);
      if (item.kind === 'transform') {
        applyTransform(frame, item);
        this.remember(frame);
        continue;
      }
      if (item.kind === 'repeat') {
        frame = this.collectTrackRepeat(item, frame, depth, output);
        continue;
      }
      if (!item.sample && item.name.toUpperCase() === 'FRAME') {
        const target = applyBody(item.body, frame);
        output.frames.push(this.freeze(target));
        replaceFrame(frame, target);
        this.remember(frame);
        continue;
      }
      if (item.sample || this.groups.has(item.name)) {
        const target = this.invocationFrame(item, frame);
        this.remember(target);
        const child = this.selectRule({
          name: item.name,
          frame: target,
          depth: depth + 1,
        });
        if (child !== null) {
          this.collectTrackRule(child, target, depth + 1, output);
        }
        continue;
      }
      if (item.name.toUpperCase() === 'MESH')
        fail('MSH-E004', 'MESH is not valid in track/camera rules');
      if (this.isosurfaces.has(item.name) || DRAWABLES.has(item.name.toUpperCase())) {
        continue;
      }
      fail('EVAL-E006', `Unknown command "${item.name}"`, item.name);
    }
    return frame;
  }

  private collectTrackRepeat(
    repeat: Repeat,
    input: MutableFrame,
    depth: number,
    output: TrackBuilder,
  ): MutableFrame {
    if (repeat.iterations > this.maxiter) {
      fail('EVAL-E011', `Repeat count ${repeat.iterations} exceeds maxiter ${this.maxiter}`);
    }
    let frame = cloneFrame(input);
    if (repeat.includeZero) {
      frame = this.collectTrackShape(repeat.body, frame, depth, output);
    }
    for (let i = 0; i < repeat.iterations; i++) {
      const first = repeat.body.items[0];
      if (
        (i > 0 || repeat.includeZero) &&
        first &&
        first.kind !== 'transform' &&
        first.continuation &&
        this.lastFrame
      )
        replaceFrame(frame, this.lastFrame);
      for (const transform of repeat.transforms) {
        applyRepeatTransform(frame, transform, repeat.total);
      }
      frame = this.collectTrackShape(repeat.body, frame, depth, output);
      if (output.frames.length >= this.maxiter) break;
    }
    return frame;
  }

  private attachment(
    clause: RuleIterator,
    index: number | null,
    clock: SampleClock | undefined,
  ): { sampled: Frame | null; track?: Track } {
    const source = this.clauseTrack(clause);
    if (index !== null) {
      const key = indexedFrame(source, index);
      return { sampled: key && clause.inverse && !clause.connections ? inverseFrame(key) : key };
    }
    let track = source;
    validateLiveConnections(source);
    if (clause.inverse && !clause.connections) {
      track = this.inverseTracks.get(source) ?? inverseAttachment(source);
      this.inverseTracks.set(source, track);
    }
    if (clock) track = this.withClock(track, clock);
    if (this.mode === 'profile' && this.profileName && trackVaries(track))
      this.profiles.varyingProfiles.add(this.profileName);
    if (track.connections) this.recording?.liveConnections.add(track);
    return { sampled: sampleTrack(track, this.options.t), track };
  }

  private sampleTrack(name: string, t: number, camera = false): Frame | null {
    const track = this.collectTrack(name, camera);
    validateLiveConnections(track);
    return sampleTrack(track, t);
  }

  private pruned(invocation: Invocation): boolean {
    const rules = this.groups.get(invocation.name) ?? [];
    const rigid = rules.some(
      (rule) => (rule.animationMode ?? invocation.frame.animationMode) !== 'dynamic',
    );
    const dynamic = rules.some(
      (rule) => (rule.animationMode ?? invocation.frame.animationMode) === 'dynamic',
    );
    if (this.recording && this.mode === 'geometry' && this.collectingTracks.size === 0 && dynamic) {
      this.recording.hasDynamic = true;
      this.recording.dynamicBoundaries.push(this.commands.length);
    }
    const cutoff = this.scene.settings.minsize;
    if (
      this.recording !== undefined &&
      invocation.frame.program !== undefined &&
      cutoff != null &&
      cutoff > 0 &&
      this.mode !== 'profile' &&
      rigid
    )
      this.recording.guards.push(invocation.frame.program);
    const pruned =
      this.mode !== 'profile' &&
      cutoff !== null &&
      cutoff !== undefined &&
      cutoff > 0 &&
      Math.abs(invocation.frame.scale) <= cutoff;
    if (pruned && invocation.frame.sharedRoot !== undefined)
      fail(
        'EVAL-E012',
        `Size pruning would omit "${invocation.name}" inside shared rule "${invocation.frame.sharedRoot}"`,
        invocation.name,
      );
    return pruned;
  }

  private checkInvocation(invocation: Invocation): void {
    if (invocation.depth > this.limits.depth) {
      fail('EVAL-E003', `Depth limit exceeded in rule "${invocation.name}"`, invocation.name);
    }
  }

  private remember(frame: MutableFrame): void {
    if (this.needsContinuation) this.lastFrame = cloneFrame(frame);
  }

  private adoptContinuation(item: ShapeItem, frame: MutableFrame): void {
    if (item.kind === 'transform' || !item.continuation) return;
    if (this.recording && frame.animationMode !== 'dynamic') this.recording.eligible = false;
    if (this.lastFrame) replaceFrame(frame, this.lastFrame);
  }

  private executeShape(shape: Shape, input: MutableFrame, depth: number): MutableFrame {
    const frame = cloneFrame(input);
    this.remember(frame);
    const sequential = shape.items.some(
      (item) =>
        item.kind !== 'transform' &&
        item.continuation &&
        (item.kind !== 'command' || !standaloneAnchor(item)),
    );
    if (sequential) this.sequenceDepth++;
    try {
      for (const item of shape.items) {
        if (item.kind === 'command' && standaloneAnchor(item)) {
          this.commandTarget(item, frame);
          continue;
        }
        this.adoptContinuation(item, frame);
        if (item.kind === 'transform') {
          applyTransform(frame, item);
          this.remember(frame);
          continue;
        }
        if (item.kind === 'repeat') {
          replaceFrame(frame, this.executeRepeat(item, frame, depth));
          continue;
        }
        this.executeCommand(item, frame, depth);
        if (!this.groups.has(item.name)) this.remember(frame);
      }
      return frame;
    } finally {
      if (sequential) this.sequenceDepth--;
    }
  }

  private invocationFrame(command: CommandInvocation, parent: MutableFrame): MutableFrame {
    if (command.sample && !this.groups.has(command.name))
      fail('EVAL-E006', `Unknown sampled rule "${command.name}"`, command.name);
    const target = applyBody(command.body, parent);
    if (command.sample) {
      const { offset, reverse } = command.sample;
      const inherited = parent.clock?.offset ?? 0;
      const shift = offset / this.trackRate(null) + (reverse ? -inherited : inherited);
      if (!Number.isFinite(shift)) fail('EVAL-E008', 'Nonfinite sample offset', command.name);
      target.clock = { offset: shift, reverse: reverse !== (parent.clock?.reverse ?? false) };
    }
    return target;
  }

  // A clock-specific binding gives retained replay and live connection checks
  // a common identity. All bindings share the underlying keys and guides.
  private withClock(track: Track, clock: SampleClock): Track {
    if (!clock.reverse && clock.offset === 0) return track;
    let bindings = this.clockTracks.get(track);
    if (!bindings) {
      bindings = new Map();
      this.clockTracks.set(track, bindings);
    }
    const key = `${clock.reverse ? '-' : '+'}:${clock.offset}`;
    let binding = bindings.get(key);
    if (!binding) {
      binding = { ...track, clock };
      bindings.set(key, binding);
    }
    return binding;
  }

  private emitSolid(name: string, frame: MutableFrame) {
    if (this.mode !== 'geometry' || this.warpMode !== null)
      fail('EVAL-E006', 'Solid expressions require geometry context', name);
    this.commands.push({ kind: 'solid', name, frame: this.freeze(frame) });
  }

  private captureAnchor(name: string | undefined, frame: MutableFrame) {
    if (name !== undefined && this.mode === 'geometry' && this.collectingTracks.size === 0)
      this.recording?.anchor(name, frame);
  }

  private commandTarget(command: CommandInvocation, frame: MutableFrame) {
    const target = applyBody(command.body, frame);
    this.captureAnchor(command.anchor, target);
    return target;
  }

  private executeCommand(command: CommandInvocation, frame: MutableFrame, depth: number): void {
    const name = command.name.toUpperCase();
    if (command.sample || this.groups.has(command.name)) {
      const target = this.invocationFrame(command, frame);
      this.remember(target);
      this.schedule({
        name: command.name,
        frame: target,
        depth: depth + 1,
        anchor: command.anchor,
      });
      return;
    }
    if (name === 'MATERIAL') {
      applyMaterial(frame, command.material);
      return;
    }
    if (this.profiles.solids?.has(command.name)) {
      this.emitSolid(command.name, this.commandTarget(command, frame));
      return;
    }
    if (this.isosurfaces.has(command.name)) {
      if (this.mode === 'geometry') {
        const target = this.commandTarget(command, frame);
        this.commands.push({
          kind: 'isosurface',
          name: command.name,
          frame: this.freeze(target),
        });
      }
      return;
    }
    if (!DRAWABLES.has(name)) {
      fail('EVAL-E006', `Unknown command "${command.name}"`, command.name);
    }
    this.executeDrawable(name, command, frame, depth);
  }

  private collectWarp(mode: 'rail' | 'body', run: () => void) {
    const saved = {
      lastFrame: this.lastFrame,
      points: this.profilePoints,
      contours: this.profileContours,
      closed: this.profileClosed,
      cap: this.profileCap,
      glyphs: this.hasGlyphs,
      inContour: this.inContour,
      mode: this.warpMode,
      rect: this.uvrect,
      stack: this.savedFrames.splice(0),
    };
    this.profilePoints = [];
    this.profileContours = [];
    this.profileClosed = false;
    this.profileCap = false;
    this.hasGlyphs = false;
    this.inContour = false;
    this.warpMode = mode;
    this.uvrect = null;
    try {
      run();
      this.curves?.finish(this.profilePoints, this.profileClosed, false);
      const contours =
        this.profileContours.length || this.hasGlyphs
          ? this.profileContours
          : this.profilePoints.length
            ? [{ points: this.profilePoints, closed: this.profileClosed }]
            : [];
      return {
        points: this.profilePoints,
        closed: this.profileClosed,
        contours,
        rect: this.uvrect as readonly [number, number, number, number] | null,
      };
    } finally {
      this.lastFrame = saved.lastFrame;
      this.profilePoints = saved.points;
      this.profileContours = saved.contours;
      this.profileClosed = saved.closed;
      this.profileCap = saved.cap;
      this.hasGlyphs = saved.glyphs;
      this.inContour = saved.inContour;
      this.warpMode = saved.mode;
      this.uvrect = saved.rect;
      this.savedFrames.splice(0);
      this.savedFrames.push(...saved.stack);
    }
  }

  private executeDrawable(
    name: string,
    command: CommandInvocation,
    frame: MutableFrame,
    depth: number,
  ): void {
    if (name === 'MESH') {
      if (this.mode !== 'geometry' || this.warpMode !== null)
        fail('MSH-E004', 'MESH is only valid in geometry rules');
      if (!command.mesh) fail('MSH-E003', 'MESH requires a resource name');
      this.commands.push({
        kind: 'mesh',
        name: command.mesh,
        frame: this.freeze(this.commandTarget(command, frame)),
      });
      return;
    }
    if (name === 'BEVEL') {
      if (this.mode !== 'profile') return;
      if (this.inContour || this.warpMode !== null || this.profileBevel || !command.bevel)
        fail('GEO-E005', 'Invalid BEVEL scope');
      this.profileBevel = command.bevel;
      return;
    }
    if (this.mode === 'profile' && this.warpMode !== null) {
      if (
        name === 'RAILWARP' ||
        name === 'CAP' ||
        (this.warpMode === 'rail' && ['GLYPHS', 'CONTOUR', 'CLOSE', 'UVRECT'].includes(name))
      )
        fail('GEO-E005', 'Invalid rail warp scope');
      if (
        this.warpMode === 'body' &&
        !this.uvrect &&
        ['VERTEX', 'BEZIERTO', 'GLYPHS', 'CONTOUR'].includes(name)
      )
        fail('GEO-E005', 'UVRECT must precede source emission');
    }
    if (name === 'UVRECT') {
      if (this.mode !== 'profile') return;
      if (this.warpMode !== 'body' || this.uvrect || !command.uvrect || this.inContour)
        fail('GEO-E005', 'Invalid UVRECT scope');
      this.uvrect = command.uvrect;
      return;
    }
    if (name === 'RAILWARP') {
      if (this.mode !== 'profile') return;
      if (
        this.inContour ||
        this.profilePoints.length ||
        this.profileClosed ||
        !command.rails ||
        !command.body
      )
        fail('GEO-E005', 'Invalid RAILWARP scope');
      const warpRoot = (): MutableFrame => ({
        ...rootFrame(),
        ...(frame.clock && { clock: frame.clock }),
      });
      const collectRail = (name: string) => {
        if (!this.groups.has(name)) fail('EVAL-E009', `Unknown rail "${name}"`, name);
        const r = this.collectWarp('rail', () =>
          this.schedule({ name, frame: warpRoot(), depth: depth + 1 }),
        );
        return r.points;
      };
      const lower = collectRail(command.rails.lower);
      const upper = collectRail(command.rails.upper);
      const body = command.body;
      const source = this.collectWarp('body', () => this.executeShape(body, warpRoot(), depth + 1));
      if (!source.rect) fail('GEO-E005', 'Warp requires UVRECT');
      try {
        this.profileContours.push(
          ...warpProfile(lower, upper, source.contours, source.rect, frame),
        );
        this.hasGlyphs = true;
      } catch (error) {
        fail('GEO-E005', error instanceof Error ? error.message : 'Invalid rail warp');
      }
      return;
    }
    if (name === 'GLYPHS') {
      if (this.mode !== 'profile') return;
      if (this.inContour || this.profilePoints.length || this.profileClosed || !command.glyphs)
        fail('GEO-E005', 'Invalid GLYPHS scope');
      this.hasGlyphs = true;
      try {
        const g = command.glyphs;
        const resource = Object.hasOwn(this.options.fonts ?? {}, g.font)
          ? this.options.fonts?.[g.font]
          : undefined;
        if (!resource) throw Error(`Font resource "${g.font}" is not bound`);
        this.profileContours.push(...glyphProfilePoints(resource, g.text, g.tolerance, frame));
      } catch (error) {
        fail('GEO-E005', error instanceof Error ? error.message : 'Invalid font resource');
      }
      return;
    }
    if (name === 'CONTOUR') {
      if (this.mode !== 'profile') return;
      if (
        this.inContour ||
        this.profilePoints.length ||
        this.profileClosed ||
        command.body === null
      )
        fail('GEO-E005', 'Invalid CONTOUR scope');
      const points = this.profilePoints;
      const savedLastFrame = this.lastFrame;
      const saved = this.savedFrames.splice(0);
      this.profilePoints = [];
      this.inContour = true;
      try {
        this.executeShape(command.body, frame, depth + 1);
        this.curves?.finish(this.profilePoints, this.profileClosed, true);
        this.profileContours.push({
          points: this.profilePoints,
          closed: this.profileClosed,
        });
      } finally {
        this.lastFrame = savedLastFrame;
        this.profilePoints = points;
        this.profileClosed = false;
        this.inContour = false;
        this.savedFrames.splice(0);
        this.savedFrames.push(...saved);
      }
      return;
    }
    if (this.mode === 'profile') {
      switch (name) {
        case 'BEZIERTO': {
          if (this.profileClosed) fail('GEO-E005', 'BEZIERTO cannot follow CLOSE');
          this.curves ??= new BezierSamples();
          this.curves.append(this.profilePoints, command.bezier, frame);
          return;
        }
        case 'VERTEX': {
          if (!this.inContour && (this.profileContours.length || this.hasGlyphs))
            fail('GEO-E005', 'Mixed profile points and contours');
          const target = this.commandTarget(command, frame);
          if (
            !target.position.every((value) => Number.isFinite(value)) ||
            !target.color.every((value) => Number.isFinite(value)) ||
            !target.weight.every((value) => Number.isFinite(value))
          ) {
            fail('GEO-E005', 'Line profile has a non-finite point');
          }
          const orientation = normalizeQuat(target.orientation);
          if (orientation === null) {
            fail('GEO-E005', 'Line profile has a degenerate orientation');
          }
          const normal = normalize(rotateVector(orientation, [0, 0, 1]));
          if (normal === null) {
            fail('GEO-E005', 'Line profile has a degenerate normal');
          }
          this.profilePoints.push({
            position: [...target.position] as unknown as Vec3,
            normal,
            color: [...target.color] as unknown as [number, number, number, number],
            weight: [...target.weight] as unknown as [number, number, number, number],
          });
          return;
        }
        case 'CLOSE':
          if (!this.inContour && (this.profileContours.length || this.hasGlyphs))
            fail('GEO-E005', 'Mixed CLOSE and contours');
          this.profileClosed = true;
          return;
        case 'CAP':
          if (this.inContour) fail('GEO-E005', 'CAP belongs outside contours');
          this.profileCap = true;
          return;
        case 'MOVETO':
        case 'FRAME':
          replaceFrame(frame, this.commandTarget(command, frame));
          return;
        case 'PUSH': {
          const target = this.commandTarget(command, frame);
          replaceFrame(frame, target);
          this.savedFrames.push(cloneFrame(target));
          return;
        }
        case 'POP': {
          const restored = this.savedFrames.pop();
          if (restored === undefined) {
            fail('EVAL-E007', 'POP on an empty frame stack', 'POP');
          }
          replaceFrame(frame, restored);
          return;
        }
        case 'RESET':
          replaceFrame(frame, rootFrame());
          this.savedFrames.length = 0;
          return;
        default:
          return;
      }
    }
    if (this.mode === 'light') {
      switch (name) {
        case 'LIGHT': {
          const target = this.commandTarget(command, frame);
          if (this.lights.length >= MAX_LIGHTS) {
            fail('EVAL-E010', `More than ${MAX_LIGHTS} lights`, 'LIGHT');
          }
          this.recording?.light(target);
          this.lights.push({
            radius: Math.abs(target.scale),
            position: [...target.position] as unknown as Vec3,
            color: [target.color[0], target.color[1], target.color[2]],
          });
          return;
        }
        case 'MOVETO':
        case 'FRAME':
          replaceFrame(frame, this.commandTarget(command, frame));
          return;
        case 'PUSH': {
          const target = this.commandTarget(command, frame);
          replaceFrame(frame, target);
          this.savedFrames.push(cloneFrame(target));
          return;
        }
        case 'POP': {
          const restored = this.savedFrames.pop();
          if (restored === undefined) {
            fail('EVAL-E007', 'POP on an empty frame stack', 'POP');
          }
          replaceFrame(frame, restored);
          return;
        }
        case 'RESET':
          replaceFrame(frame, rootFrame());
          this.savedFrames.length = 0;
          return;
        default:
          return;
      }
    }
    if (name === 'LIGHT') return;
    if (
      ['LINETO', 'ALINETO', 'SLINETO', 'BLENDTO', 'AMOVETO'].includes(name) &&
      frame.animationMode !== 'dynamic'
    ) {
      const profile = command.profile ?? this.scene.settings.linerule;
      if (profile) this.profiles.rigidProfiles.add(profile);
    }
    const target = this.commandTarget(command, frame);
    switch (name) {
      case 'BALL':
        this.commands.push({ kind: 'ball', frame: this.freeze(target) });
        return;
      case 'VERTEX':
        this.commands.push({ kind: 'vertex', frame: this.freeze(target) });
        return;
      case 'LINETO':
      case 'SLINETO':
      case 'BLENDTO':
      case 'ALINETO':
      case 'AMOVETO': {
        const explicitProfile = command.profile;
        if (explicitProfile !== undefined) {
          if (name !== 'LINETO' && name !== 'ALINETO') {
            fail(
              'EVAL-E008',
              'Line profile selectors are only valid on LINETO and ALINETO',
              command.name,
            );
          }
          if (
            !this.groups.has(explicitProfile) &&
            !this.profiles.operations?.has(explicitProfile)
          ) {
            fail('EVAL-E009', `Unknown linerule "${explicitProfile}"`, explicitProfile);
          }
        }
        const profile =
          explicitProfile !== undefined && explicitProfile !== this.scene.settings.linerule
            ? explicitProfile
            : undefined;
        if (profile !== undefined) this.usedProfiles.add(profile);
        if (name === 'AMOVETO' && this.pathIdsEnabled) this.pathId++;
        let from = this.freeze(frame);
        let to = this.freeze(target);
        if (name === 'ALINETO') {
          if (this.recording && frame.animationMode !== 'dynamic') this.recording.eligible = false;
          from = this.additiveEndpoint ?? from;
          const original = to;
          to = {
            ...to,
            position: [
              from.position[0] + target.position[0],
              from.position[1] + target.position[1],
              from.position[2] + target.position[2],
            ],
          };
          if (this.recording?.dynamicFrames.has(original)) this.recording.dynamicFrames.add(to);
        }
        this.additiveEndpoint = to;
        this.commands.push({
          kind: 'segment',
          from,
          to,
          command: name,
          ...(this.pathIdsEnabled ? { path: this.pathId } : {}),
          ...(profile === undefined ? {} : { profile }),
        });
        replaceFrame(frame, target);
        return;
      }
      case 'MOVETO':
        this.additiveEndpoint = this.freeze(target);
        if (this.pathIdsEnabled) this.pathId++;
        replaceFrame(frame, target);
        return;
      case 'FRAME':
        replaceFrame(frame, target);
        return;
      case 'NEWLINE':
        this.additiveEndpoint = null;
        if (this.pathIdsEnabled) this.pathId++;
        return;
      case 'FACENORMALS':
      case 'WORLDTRANSFORM':
      case 'SQRDIR':
      case 'DEBUG':
        return;
      case 'HASH':
        if (
          this.recording !== undefined &&
          target.program !== undefined &&
          target.animationMode !== 'dynamic'
        )
          this.recording.eligible = false;
        this.lookupHash(target.position, true);
        return;
      case 'PUSH':
        replaceFrame(frame, target);
        this.savedFrames.push(cloneFrame(target));
        return;
      case 'POP': {
        const restored = this.savedFrames.pop();
        if (restored === undefined) {
          fail('EVAL-E007', 'POP on an empty frame stack', 'POP');
        }
        replaceFrame(frame, restored);
        return;
      }
      case 'RESET':
        this.additiveEndpoint = null;
        if (this.pathIdsEnabled) this.pathId++;
        replaceFrame(frame, rootFrame());
        this.savedFrames.length = 0;
        return;
      default:
        return;
    }
  }

  private flatSweep(rule: Rule): Rule | null {
    const known = this.sweepEligibility.get(rule);
    if (known !== undefined) return known;
    const items = withoutAnchors(rule.body.items);
    const line = items[1];
    const eligible =
      line?.kind === 'command' &&
      line.profile !== undefined &&
      items.every(
        (item, i) =>
          item.kind === 'command' &&
          !this.groups.has(item.name) &&
          !this.isosurfaces.has(item.name) &&
          (i === 0
            ? item.name.toUpperCase() === 'MOVETO'
            : item.name.toUpperCase() === 'LINETO' && item.profile === line.profile),
      );
    // The sweep template counts directly from its rule body.
    const sweep = eligible
      ? rule.body.items === items
        ? rule
        : { ...rule, body: { ...rule.body, items } }
      : null;
    this.sweepEligibility.set(rule, sweep);
    return sweep;
  }

  private selectRule(invocation: Invocation): Rule | null {
    const rule = this.chooseRule(invocation);
    if (
      rule?.iterators[0]?.projection &&
      (this.options.projections === null ||
        this.mode !== 'geometry' ||
        this.collectingTracks.size > 0)
    )
      fail(
        'EVAL-E013',
        'Projection requires a geometry placement outside target definitions',
        rule.name,
      );
    if (rule && invocation.anchor) this.captureAnchor(invocation.anchor, invocation.frame);
    if (
      rule?.shared &&
      this.mode === 'geometry' &&
      this.collectingTracks.size === 0 &&
      this.warpMode === null
    ) {
      invocation.frame.sharedRoot ??= rule.name;
      const sweep = this.recording && this.flatSweep(rule);
      if (sweep) this.recording?.sharedSweeps.set(this.commands.length, sweep);
    }
    if (rule?.animationMode !== undefined) invocation.frame.animationMode = rule.animationMode;
    if (
      this.mode === 'geometry' &&
      this.collectingTracks.size === 0 &&
      invocation.frame.animationMode === 'dynamic' &&
      this.recording
    ) {
      this.recording.hasDynamic = true;
      this.recording.dynamicBoundaries.push(this.commands.length);
    }
    return rule;
  }
  private chooseRule(invocation: Invocation): Rule | null {
    const rules = this.groups.get(invocation.name);
    if (rules === undefined || rules.length === 0) return null;

    const strategy = this.selectors.get(invocation.name) ?? 'weight';
    if (!SELECTORS.has(strategy)) {
      fail(
        'EVAL-E002',
        `Unknown selector strategy "${strategy}" for rule "${invocation.name}"`,
        invocation.name,
      );
    }

    if (
      this.recording !== undefined &&
      invocation.frame.program !== undefined &&
      invocation.frame.animationMode !== 'dynamic' &&
      (strategy === 'hash' || strategy === 'autohash')
    )
      this.recording.eligible = false;
    switch (strategy) {
      case 'sequential':
        return this.selectSequential(invocation.name, rules);
      case 'depth':
        return selectByThreshold(rules, invocation.depth, this.wrapMode());
      case 'hash':
        return selectByThreshold(
          rules,
          this.lookupHash(invocation.frame.position, false),
          this.wrapMode(),
        );
      case 'autohash':
        return selectByThreshold(
          rules,
          this.lookupHash(invocation.frame.position, true),
          this.wrapMode(),
        );
      default:
        return this.selectWeighted(invocation.name, rules);
    }
  }

  private wrapMode(): 'none' | 'repeat' | 'clamp' {
    return this.scene.settings.wrapmode ?? 'clamp';
  }

  private selectSequential(name: string, rules: readonly Rule[]): Rule | null {
    let cursor = this.sequentialCursors.get(name) ?? 0;
    if (cursor >= rules.length) {
      const wrap = this.wrapMode();
      if (wrap === 'none') return null;
      if (wrap === 'repeat') {
        cursor = 0;
      } else {
        return rules[rules.length - 1] ?? null;
      }
    }
    this.sequentialCursors.set(name, cursor + 1);
    return rules[cursor] ?? null;
  }

  private selectWeighted(name: string, rules: readonly Rule[]): Rule | null {
    let total = 0;
    for (const rule of rules) {
      const weight = rule.weight;
      if (!Number.isFinite(weight) || weight < 0) {
        fail('EVAL-E005', `Invalid rule weight ${weight} in "${name}"`, name);
      }
      total += weight;
    }
    if (total === 0) {
      fail('EVAL-E004', `Zero total weight for rule "${name}"`, name);
    }

    const next = this.options.rng.next();
    if (!Number.isFinite(next) || next < 0 || next >= 1) {
      fail('EVAL-E005', `RNG value ${next} is outside [0, 1)`, name);
    }
    const x = next * total;
    let cumulative = 0;
    for (const rule of rules) {
      cumulative += rule.weight;
      if (cumulative > x) return rule;
    }
    return rules[rules.length - 1] ?? null;
  }

  private lookupHash(position: Vec3, update: boolean): number {
    const qx = Math.round(position[0] * HASH_CELL);
    const qy = Math.round(position[1] * HASH_CELL);
    const qz = Math.round(position[2] * HASH_CELL);
    const bucket = Math.abs((qx * P1 + qy * P2 + qz * P3) % HASH_BUCKETS);
    const key = `${qx},${qy},${qz}`;

    let entries = this.hashEntries.get(bucket);
    if (entries === undefined) {
      if (!update) return 0;
      entries = new Map();
      this.hashEntries.set(bucket, entries);
    }
    const count = entries.get(key);
    if (count === undefined) {
      if (update) entries.set(key, 1);
      return 0;
    }
    if (update) entries.set(key, count + 1);
    return count;
  }
}

function sceneUsesProfileSelectors(scene: SceneDef, groups: Map<string, readonly Rule[]>): boolean {
  const startshape = scene.settings.startshape;
  if (startshape === null || startshape === undefined) return false;
  const visited = new Set<string>();
  const walkRule = (name: string): boolean => {
    if (visited.has(name)) return false;
    visited.add(name);
    for (const rule of groups.get(name) ?? []) {
      if (walkShape(rule.body)) return true;
    }
    return false;
  };
  const walkShape = (shape: Shape): boolean => {
    for (const item of shape.items) {
      if (item.kind === 'transform') continue;
      if (item.kind === 'repeat') {
        if (walkShape(item.body)) return true;
        continue;
      }
      if (standaloneAnchor(item)) continue;
      if (item.profile !== undefined) return true;
      if (groups.has(item.name) && walkRule(item.name)) return true;
      if (item.body !== null && walkShape(item.body)) return true;
    }
    return false;
  };
  return walkRule(startshape);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function validateOptions(options: unknown): void {
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    fail('EVAL-E008', 'EvalOptions must be an object');
  }
  const input = options as Record<string, unknown>;
  const seed = input.seed;
  if (typeof seed !== 'number' || !Number.isFinite(seed)) {
    fail('EVAL-E008', 'EvalOptions.seed must be a finite number');
  }
  const t = input.t;
  if (typeof t !== 'number' || !Number.isFinite(t)) {
    fail('EVAL-E008', 'EvalOptions.t must be a finite number');
  }
  if (typeof input.rng !== 'object' || input.rng === null) {
    fail('EVAL-E008', 'EvalOptions.rng must be an object');
  }
  const rng = input.rng as { reset?: unknown; next?: unknown };
  if (typeof rng.reset !== 'function' || typeof rng.next !== 'function') {
    fail('EVAL-E008', 'EvalOptions.rng must implement reset(seed) and next()');
  }
  if (input.params !== undefined) {
    if (typeof input.params !== 'object' || input.params === null || Array.isArray(input.params)) {
      fail('EVAL-E008', 'EvalOptions.params must be an object');
    }
    for (const value of Object.values(input.params)) {
      if (
        typeof value !== 'number' &&
        typeof value !== 'boolean' &&
        typeof value !== 'string' &&
        !readQuaternion(value)
      ) {
        fail('EVAL-E008', 'Expected a scalar or quaternion in EvalOptions.params');
      }
    }
  }
  if (input.limits !== undefined) {
    if (typeof input.limits !== 'object' || input.limits === null || Array.isArray(input.limits)) {
      fail('EVAL-E008', 'EvalOptions.limits must be an object');
    }
    for (const key of ['depth', 'stack'] as const) {
      const value = (input.limits as Record<string, unknown>)[key];
      if (value !== undefined && (typeof value !== 'number' || !Number.isFinite(value))) {
        fail('EVAL-E008', `EvalOptions.limits.${key} must be a finite number`);
      }
    }
  }
}

function validateScene(scene: unknown): void {
  if (!isPlainObject(scene)) {
    fail('EVAL-E008', 'SceneDef must be a plain object');
  }
  if (!isPlainObject(scene.settings)) {
    fail('EVAL-E008', 'SceneDef.settings must be a plain object');
  }
  if (!Array.isArray(scene.rules)) {
    fail('EVAL-E008', 'SceneDef.rules must be an array');
  }
  if (!Array.isArray(scene.selectors)) {
    fail('EVAL-E008', 'SceneDef.selectors must be an array');
  }
  if (!Array.isArray(scene.sources)) {
    fail('EVAL-E008', 'SceneDef.sources must be an array');
  }
  if (!Array.isArray(scene.settings.isosurfaces)) {
    fail('EVAL-E008', 'SceneDef.settings.isosurfaces must be an array');
  }
  const startshape = scene.settings.startshape;
  if (startshape !== null && typeof startshape !== 'string') {
    fail('EVAL-E008', 'SceneDef.settings.startshape must be a string or null');
  }
  const lightRule = scene.settings.lightRule;
  if (lightRule !== undefined && lightRule !== null && typeof lightRule !== 'string') {
    fail('EVAL-E008', 'SceneDef.settings.lightRule must be a string or null');
  }
  const camerarule = scene.settings.camerarule;
  if (camerarule !== undefined && camerarule !== null && typeof camerarule !== 'string') {
    fail('EVAL-E008', 'SceneDef.settings.camerarule must be a string or null');
  }
  const cameraTarget = scene.settings.cameraTarget;
  if (cameraTarget !== undefined && cameraTarget !== null && typeof cameraTarget !== 'string') {
    fail('EVAL-E008', 'SceneDef.settings.cameraTarget must be a string or null');
  }
  const fps = scene.settings.fps;
  if (
    fps !== undefined &&
    fps !== null &&
    (typeof fps !== 'number' || !Number.isFinite(fps) || fps <= 0)
  ) {
    fail('EVAL-E008', 'SceneDef.settings.fps must be a positive finite number or null');
  }
  const minsize = scene.settings.minsize;
  if (
    minsize !== null &&
    minsize !== undefined &&
    (typeof minsize !== 'number' || !Number.isFinite(minsize) || minsize < 0)
  ) {
    fail('EVAL-E008', 'SceneDef.settings.minsize must be a non-negative finite number or null');
  }
  const maxiter = scene.settings.maxiter;
  if (
    maxiter !== undefined &&
    maxiter !== null &&
    (typeof maxiter !== 'number' || !Number.isInteger(maxiter) || maxiter <= 0)
  ) {
    fail('EVAL-E008', 'SceneDef.settings.maxiter must be a positive integer or null');
  }
}

function validateMode(value: unknown): void {
  if (value !== null && value !== 'bfs' && value !== 'dfs') {
    fail('EVAL-E008', `Invalid evalmode "${String(value)}"`);
  }
}

function validateWrapMode(value: unknown): void {
  if (value !== null && value !== 'none' && value !== 'repeat' && value !== 'clamp') {
    fail('EVAL-E008', `Invalid wrapmode "${String(value)}"`);
  }
}

function selectByThreshold(
  rules: readonly Rule[],
  threshold: number,
  wrap: 'none' | 'repeat' | 'clamp',
): Rule | null {
  for (const rule of rules) {
    if (rule.weight >= threshold) return rule;
  }
  if (wrap === 'none') return null;
  return rules[rules.length - 1] ?? null;
}
