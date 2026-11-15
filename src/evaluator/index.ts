import type { Command, CommandInvocation, Rule, SceneDef, Shape, Vec3 } from '../ir/index.js';
import { applyTransform, cloneFrame, freezeFrame, rootFrame } from './frame.js';
import type { MutableFrame } from './frame.js';
import {
  DEFAULT_LIMITS,
  type EvalDiagnostic,
  type EvalLimits,
  type EvalOptions,
  type EvalResult,
} from './types.js';

export type { EvalDiagnostic, EvalLimits, EvalOptions, EvalResult, Rng } from './types.js';
export { DEFAULT_LIMITS } from './types.js';

const HASH_CELL = 100000;
const HASH_BUCKETS = 256;
const P1 = 73856093;
const P2 = 19349663;
const P3 = 83492791;

const DRAWABLES: ReadonlySet<string> = new Set([
  'VERTEX',
  'LINETO',
  'SLINETO',
  'BLENDTO',
  'MOVETO',
  'ALINETO',
  'AMOVETO',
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

class EvalFailure extends Error {
  readonly diagnostic: EvalDiagnostic;

  constructor(diagnostic: EvalDiagnostic) {
    super(diagnostic.message);
    this.name = 'EvalFailure';
    this.diagnostic = diagnostic;
  }
}

function fail(code: string, message: string, rule?: string): never {
  throw new EvalFailure(rule === undefined ? { code, message } : { code, message, rule });
}

interface Invocation {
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
  try {
    const state = new EvalState(scene, options);
    return { ok: true, stream: state.run(), diagnostics: [] };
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

class EvalState {
  private readonly scene: SceneDef;
  private readonly options: EvalOptions;
  private readonly limits: EvalLimits;
  private readonly groups = new Map<string, readonly Rule[]>();
  private readonly selectors = new Map<string, string>();
  private readonly isosurfaces = new Set<string>();
  private readonly commands: Command[] = [];
  private readonly sequentialCursors = new Map<string, number>();
  private readonly hashEntries = new Map<number, Map<string, number>>();
  private readonly savedFrames: MutableFrame[] = [];
  private readonly queue: Invocation[] = [];
  private frontier = 0;

  constructor(scene: SceneDef, options: EvalOptions) {
    validateOptions(options);
    validateScene(scene);
    this.scene = scene;
    this.options = options;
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
  }

  run() {
    const startshape = this.scene.settings.startshape;
    if (startshape === null || !this.groups.has(startshape)) {
      fail(
        'EVAL-E001',
        startshape === null ? 'Missing startshape' : `Unknown startshape "${startshape}"`,
        startshape ?? undefined,
      );
    }

    this.options.rng.reset(this.options.seed);
    const mode = this.scene.settings.evalmode ?? 'dfs';
    this.schedule({ name: startshape, frame: rootFrame(), depth: 0 });
    if (mode === 'bfs') this.drainQueue();

    return { irVersion: 1 as const, commands: this.commands };
  }

  private schedule(invocation: Invocation): void {
    this.checkInvocation(invocation);
    this.enterFrontier(invocation.name);
    if (this.scene.settings.evalmode === 'bfs') {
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
        this.executeShape(rule.body, invocation.frame, invocation.depth);
      }
    } finally {
      this.frontier--;
    }
  }

  private runDfs(root: Invocation): void {
    const tasks: DfsTask[] = [{ kind: 'invoke', invocation: root }];
    while (tasks.length > 0) {
      const task = tasks.pop();
      if (task === undefined) break;
      if (task.kind === 'invoke') {
        this.startDfsInvocation(task.invocation, tasks);
      } else {
        this.stepDfsBody(task, tasks);
      }
    }
  }

  private startDfsInvocation(invocation: Invocation, tasks: DfsTask[]): void {
    this.checkInvocation(invocation);
    const rule = this.selectRule(invocation);
    if (rule === null) {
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
    if (item.kind === 'transform') {
      applyTransform(task.frame, item);
      task.index++;
      tasks.push(task);
      return;
    }

    if (this.groups.has(item.name)) {
      const target = applyBody(item.body, task.frame);
      task.index++;
      tasks.push(task);
      this.enterFrontier(item.name);
      tasks.push({
        kind: 'invoke',
        invocation: { name: item.name, frame: target, depth: task.depth + 1 },
      });
      return;
    }

    if (this.isosurfaces.has(item.name)) {
      const target = applyBody(item.body, task.frame);
      this.commands.push({
        kind: 'isosurface',
        name: item.name,
        frame: freezeFrame(target),
      });
      task.index++;
      tasks.push(task);
      return;
    }

    const name = item.name.toUpperCase();
    if (!DRAWABLES.has(name)) {
      fail('EVAL-E006', `Unknown command "${item.name}"`, item.name);
    }
    this.executeDrawable(name, item, task.frame);
    task.index++;
    tasks.push(task);
  }

  private checkInvocation(invocation: Invocation): void {
    if (invocation.depth > this.limits.depth) {
      fail('EVAL-E003', `Depth limit exceeded in rule "${invocation.name}"`, invocation.name);
    }
  }

  private executeShape(shape: Shape, input: MutableFrame, depth: number): MutableFrame {
    const frame = cloneFrame(input);
    for (const item of shape.items) {
      if (item.kind === 'transform') {
        applyTransform(frame, item);
        continue;
      }
      this.executeCommand(item, frame, depth);
    }
    return frame;
  }

  private executeCommand(command: CommandInvocation, frame: MutableFrame, depth: number): void {
    const name = command.name.toUpperCase();
    if (this.groups.has(command.name)) {
      const target = applyBody(command.body, frame);
      this.schedule({ name: command.name, frame: target, depth: depth + 1 });
      return;
    }
    if (this.isosurfaces.has(command.name)) {
      const target = applyBody(command.body, frame);
      this.commands.push({
        kind: 'isosurface',
        name: command.name,
        frame: freezeFrame(target),
      });
      return;
    }
    if (!DRAWABLES.has(name)) {
      fail('EVAL-E006', `Unknown command "${command.name}"`, command.name);
    }
    this.executeDrawable(name, command, frame);
  }

  private executeDrawable(name: string, command: CommandInvocation, frame: MutableFrame): void {
    const target = applyBody(command.body, frame);
    switch (name) {
      case 'VERTEX':
        this.commands.push({ kind: 'vertex', frame: freezeFrame(target) });
        return;
      case 'LINETO':
      case 'SLINETO':
      case 'BLENDTO':
      case 'ALINETO':
      case 'AMOVETO':
        this.commands.push({
          kind: 'segment',
          from: freezeFrame(frame),
          to: freezeFrame(target),
          command: name,
        });
        replaceFrame(frame, target);
        return;
      case 'MOVETO':
      case 'FRAME':
        replaceFrame(frame, target);
        return;
      case 'NEWLINE':
      case 'FACENORMALS':
      case 'WORLDTRANSFORM':
      case 'SQRDIR':
      case 'DEBUG':
        return;
      case 'HASH':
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
        replaceFrame(frame, rootFrame());
        this.savedFrames.length = 0;
        return;
      default:
        return;
    }
  }

  private selectRule(invocation: Invocation): Rule | null {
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
      if (typeof value !== 'number' && typeof value !== 'boolean' && typeof value !== 'string') {
        fail('EVAL-E008', 'EvalOptions.params values must be numbers, booleans, or strings');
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

function applyBody(body: Shape | null, frame: MutableFrame): MutableFrame {
  const target = cloneFrame(frame);
  if (body === null) return target;
  for (const item of body.items) {
    if (item.kind === 'transform') applyTransform(target, item);
  }
  return target;
}

function replaceFrame(frame: MutableFrame, source: MutableFrame): void {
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
