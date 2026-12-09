import type { EvalDiagnostic, EvalResult, Rng } from '../../../src/evaluator/index.js';
import type {
  CommandStream,
  Rule,
  SceneDef,
  Selector,
  Settings,
  Shape,
  ShapeItem,
} from '../../../src/ir/index.js';

export function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    angleMode: 'degrees',
    startshape: 'START',
    minsize: null,
    duration: null,
    fps: null,
    maxiter: null,
    lightRule: null,
    cameraTarget: null,
    background: null,
    hashsize: null,
    cellsize: null,
    center: false,
    normal: null,
    linerule: null,
    camerarule: null,
    evalmode: null,
    wrapmode: null,
    uniforms: [],
    isosurfaces: [],
    ...overrides,
  };
}

export function scene(
  rules: readonly Rule[],
  options: {
    selectors?: readonly Selector[];
    settings?: Partial<Settings>;
  } = {},
): SceneDef {
  return {
    rules,
    selectors: options.selectors ?? [],
    settings: settings(options.settings),
    sources: [],
  };
}

export function rule(name: string, weight: number, ...items: ShapeItem[]): Rule {
  return { kind: 'rule', name, weight, iterators: [], fps: null, body: shape(...items) };
}

export function shape(...items: ShapeItem[]): Shape {
  return { kind: 'shape', items };
}

export function transform(key: string, value: number): ShapeItem {
  return { kind: 'transform', key, value, unit: null };
}

export function command(name: string, body: Shape | null = null): ShapeItem {
  return { kind: 'command', name, body };
}

export function selector(name: string, strategy: string): Selector {
  return { kind: 'selector', name, strategy, arg: null };
}

export function scriptedRng(
  values: readonly number[],
): Rng & { calls: number[]; resets: number[] } {
  let index = 0;
  const calls: number[] = [];
  const resets: number[] = [];
  return {
    calls,
    resets,
    reset(seed: number) {
      resets.push(seed);
      index = 0;
    },
    next() {
      const value = values[index % values.length] ?? 0;
      index += 1;
      calls.push(value);
      return value;
    },
  };
}

export function ok(result: EvalResult): CommandStream {
  if (!result.ok) {
    throw new Error(`expected evaluation success: ${result.diagnostics[0]?.code}`);
  }
  return result.stream;
}

export function error(result: EvalResult): EvalDiagnostic {
  if (result.ok) throw new Error('expected evaluation failure');
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error('expected a diagnostic');
  return diagnostic;
}

export function vertexPositions(stream: CommandStream): number[][] {
  return stream.commands
    .filter((entry) => entry.kind === 'vertex')
    .map((entry) => (entry.kind === 'vertex' ? [...entry.frame.position] : []));
}

export function segmentPositions(stream: CommandStream): number[][][] {
  return stream.commands
    .filter((entry) => entry.kind === 'segment')
    .map((entry) =>
      entry.kind === 'segment' ? [[...entry.from.position], [...entry.to.position]] : [],
    );
}
