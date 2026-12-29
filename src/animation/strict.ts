import { ModelerError } from '../api/errors.js';
import type { EvalOptions } from '../evaluator/index.js';
import { evaluateForAnimation } from '../evaluator/index.js';
import type { EvaluationRecording } from '../evaluator/recording.js';
import { buildGeometry, joinGeometry } from '../geometry/index.js';
import type { GeometryBuffers, GeometryOptions } from '../geometry/index.js';
import { standaloneAnchor } from '../ir/anchors.js';
import type { Command, CommandStream, SceneDef, Shape } from '../ir/index.js';
import { ProgramAnalysis, finiteBounds, maxScale, minScale } from './analysis.js';
import { type AnimationPlan, createAnimationPlan } from './plan.js';

function reject(message: string): never {
  throw new ModelerError('ANIM-E005', message);
}
function geometry(
  stream: CommandStream,
  options: GeometryOptions,
  sweeps?: EvaluationRecording['sharedSweeps'],
): GeometryBuffers {
  const result = buildGeometry(stream, options, sweeps);
  if (!result.ok) {
    const error = result.diagnostics[0];
    throw new ModelerError(error?.code ?? 'GEO-E004', error?.message ?? 'Geometry build failed');
  }
  return result.buffers;
}
/** Conservative whole-graph proof: omitted/pruned invocations still matter. */
function mixedDependencies(scene: SceneDef): { dynamic: boolean; stateful: boolean } {
  const groups = new Map<string, SceneDef['rules'][number][]>();
  for (const rule of scene.rules) groups.set(rule.name, [...(groups.get(rule.name) ?? []), rule]);
  const selectors = new Map(scene.selectors.map((value) => [value.name, value.strategy]));
  const seen = new Set<string>();
  const pending: { name: string; dynamic: boolean }[] = [
    { name: scene.settings.startshape ?? '', dynamic: false },
  ];
  let dynamic = false;
  let stateful = false;
  const shape = (body: Shape, inherited: boolean): void => {
    for (const item of body.items) {
      if (item.kind === 'transform') continue;
      if (item.kind === 'repeat') shape(item.body, inherited);
      else {
        if (standaloneAnchor(item)) continue;
        if (item.name === 'HASH') stateful = true;
        pending.push({ name: item.name, dynamic: inherited });
        if (item.body) shape(item.body, inherited);
      }
    }
  };
  while (pending.length) {
    const invocation = pending.pop();
    if (!invocation) break;
    const key = `${invocation.name}:${invocation.dynamic}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rules = groups.get(invocation.name) ?? [];
    const selector = selectors.get(invocation.name);
    if (rules.length > 1 || selector === 'hash' || selector === 'autohash') stateful = true;
    for (const rule of rules) {
      if (invocation.dynamic && rule.animationMode === 'rigid')
        reject('Rigid reset inside dynamic traversal has unproven construction membership');
      const mode =
        rule.animationMode === undefined ? invocation.dynamic : rule.animationMode === 'dynamic';
      dynamic ||= mode;
      shape(rule.body, mode);
    }
  }
  return { dynamic, stateful };
}

interface Classified {
  readonly rigid: readonly Command[];
  readonly dynamic: ReadonlyMap<number, readonly Command[]>;
  readonly gaps: ReadonlySet<number>;
}
function classify(stream: CommandStream, recording: EvaluationRecording): Classified {
  const rigid: Command[] = [];
  const dynamic = new Map<number, Command[]>();
  const gaps = new Set<number>();
  const boundaries = new Set(recording.dynamicBoundaries);
  let pending = 0;
  let triangleMode: boolean | undefined;
  for (let index = 0; index <= stream.commands.length; index++) {
    if (boundaries.has(index)) gaps.add(rigid.length);
    const command = stream.commands[index];
    if (!command) break;
    const frames = command.kind === 'segment' ? [command.from, command.to] : [command.frame];
    const modes = frames.map((frame) => recording.dynamicFrames.has(frame));
    if (modes.some((mode) => mode !== modes[0]))
      reject('Connected geometry crosses rigid/dynamic owners');
    const isDynamic = modes[0] === true;
    if (command.kind === 'vertex') {
      if (pending && triangleMode !== isDynamic) reject('Triangle crosses rigid/dynamic owners');
      triangleMode = isDynamic;
      pending = (pending + 1) % 3;
    } else if (pending && triangleMode !== isDynamic)
      reject('Incomplete triangle at a retention boundary');
    if (isDynamic) {
      const entries = dynamic.get(rigid.length) ?? [];
      entries.push(command);
      dynamic.set(rigid.length, entries);
      gaps.add(rigid.length);
    } else rigid.push(command);
  }
  if (pending) reject('Incomplete retained triangle');
  // Building separate runs must never introduce internal caps or split triples.
  const paths = new Map<number, string>();
  let start = 0;
  for (let index = 0; index < rigid.length; index++) {
    if (gaps.has(index)) {
      if (pending) reject('Triangle crosses an empty dynamic boundary');
      start = index;
    }
    const command = rigid[index];
    if (!command) continue;
    pending = command.kind === 'vertex' ? (pending + 1) % 3 : 0;
    if (command.kind === 'segment') {
      if (command.path === undefined && gaps.size)
        reject('Partitioned paths require explicit path ownership');
      if (command.path !== undefined) {
        const owner = `rigid:${start}`;
        const previous = paths.get(command.path);
        if (previous !== undefined && previous !== owner)
          reject('Connected path crosses a partition boundary');
        paths.set(command.path, owner);
      }
    }
  }
  for (const [gap, commands] of dynamic)
    for (const command of commands) {
      if (command.kind !== 'segment' || command.path === undefined) continue;
      const owner = `dynamic:${gap}`;
      const previous = paths.get(command.path);
      if (previous !== undefined && previous !== owner)
        reject('Connected path crosses a partition boundary');
      paths.set(command.path, owner);
    }
  return { rigid, dynamic, gaps };
}

export function whollyDynamic(stream: CommandStream, recording: EvaluationRecording): boolean {
  return stream.commands.every((command) =>
    (command.kind === 'segment' ? [command.from, command.to] : [command.frame]).every((frame) =>
      recording.dynamicFrames.has(frame),
    ),
  );
}

export function compileAnimationGeometry(
  scene: SceneDef,
  stream: CommandStream,
  recording: EvaluationRecording,
  options: GeometryOptions,
  evaluation: EvalOptions,
  capacity: number,
  partsSupported: boolean,
): {
  readonly plan: AnimationPlan | null;
  readonly buffers: GeometryBuffers;
  readonly parts?: readonly GeometryBuffers[];
} {
  const dependencies = mixedDependencies(scene);
  if (!recording.hasDynamic && !dependencies.dynamic) {
    const retained = createAnimationPlan(
      scene,
      stream,
      recording.forRigidPlan(),
      capacity,
      options,
    );
    if (!retained)
      reject(
        'Rigid geometry cannot be retained safely; mark the changing construction dynamic or simplify its unsupported dependency',
      );
    return {
      plan: retained.plan,
      buffers: geometry(retained.stream, options, recording.sharedSweeps),
    };
  }
  const analysis = new ProgramAnalysis();
  const cutoff = scene.settings.minsize ?? 0;
  for (const guard of recording.guards) {
    const bounds = analysis.bounds(guard);
    if (!finiteBounds(bounds) || (minScale(bounds) <= cutoff && maxScale(bounds) > cutoff))
      reject('Rigid invocation membership changes across a pruning boundary');
  }
  if (whollyDynamic(stream, recording)) return { plan: null, buffers: geometry(stream, options) };
  const classified = classify(stream, recording);
  if (classified.rigid.length === 0) return { plan: null, buffers: geometry(stream, options) };
  if (dependencies.stateful) reject('Mixed selection state has unproven rigid membership');
  if (!partsSupported)
    throw new ModelerError(
      'ANIM-E006',
      'Mixed rigid/dynamic geometry requires backend.uploadParts',
    );
  const retained = createAnimationPlan(
    scene,
    { ...stream, commands: classified.rigid },
    recording.forRigidPlan(),
    capacity,
    options,
  );
  if (!retained) reject('Rigid partition cannot be retained safely');
  type Part =
    | { readonly kind: 'rigid'; readonly buffers: GeometryBuffers }
    | { readonly kind: 'dynamic'; readonly gap: number; key: string; buffers: GeometryBuffers };
  const parts: Part[] = [];
  const keyFor = (value: CommandStream) => {
    const { lights: _lights, camera: _camera, ...mesh } = value;
    return JSON.stringify(mesh, (_key, value: unknown) =>
      typeof value === 'number' && Object.is(value, -0) ? { negativeZero: true } : value,
    );
  };
  let start = 0;
  for (let index = 0; index <= retained.stream.commands.length; index++) {
    if (!classified.gaps.has(index)) continue;
    if (index > start)
      parts.push({
        kind: 'rigid',
        buffers: geometry(
          { ...retained.stream, commands: retained.stream.commands.slice(start, index) },
          options,
        ),
      });
    const dynamicStream = { ...stream, commands: classified.dynamic.get(index) ?? [] };
    parts.push({
      kind: 'dynamic',
      gap: index,
      key: keyFor(dynamicStream),
      buffers: geometry(dynamicStream, options),
    });
    start = index;
  }
  if (start < retained.stream.commands.length)
    parts.push({
      kind: 'rigid',
      buffers: geometry(
        { ...retained.stream, commands: retained.stream.commands.slice(start) },
        options,
      ),
    });
  const initial = parts.map((part) => part.buffers);
  return {
    buffers: joinGeometry(initial),
    parts: initial,
    plan: {
      kind: 'bones',
      sample(t) {
        const sampled = evaluateForAnimation(scene, { ...evaluation, t });
        if (!sampled.result.ok) {
          const error = sampled.result.diagnostics[0];
          throw new ModelerError(
            error?.code ?? 'ANIM-E005',
            error?.message ?? 'Dynamic evaluation failed',
          );
        }
        const currentStream = sampled.result.stream;
        const next = classify(currentStream, sampled.recording);
        if (
          next.rigid.length !== classified.rigid.length ||
          [...next.gaps].some((gap) => !classified.gaps.has(gap))
        )
          reject('Geometry changed across an unproven rigid/dynamic boundary');
        const prepared = parts.map((part) => {
          if (part.kind === 'rigid') return part.buffers;
          const stream = { ...currentStream, commands: next.dynamic.get(part.gap) ?? [] };
          const key = keyFor(stream);
          if (key !== part.key) {
            const buffers = geometry(stream, options);
            part.buffers = buffers;
            part.key = key;
          }
          return part.buffers;
        });
        return {
          anchors: sampled.recording.anchors,
          bones: retained.plan.sample(t).bones,
          lights: sampled.result.stream.lights ?? [],
          camera: sampled.result.stream.camera ?? null,
          parts: prepared,
        };
      },
    },
  };
}
