import { MAX_PROFILE_DEPTH, type ProfileOperation, type SolidOperation } from '../ir/types.js';
import type {
  BooleanCall,
  BooleanExpression,
  NumberLiteral,
  ParamReference,
  ProfileExpression,
  RuleIterator,
  Shape,
  SolidExpression,
  TopLevel,
  TrackExpression,
  TrackOperand,
} from './ast.js';
import type { Span } from './token.js';

export interface UnitStatement {
  readonly statement: TopLevel;
  readonly sourceId: number;
}

interface Binding {
  readonly expr: TrackExpression | ProfileExpression | SolidExpression | BooleanExpression;
  readonly sourceId: number;
}

export const MAX_TRACK_LINKS = 64;
type Modifiers = Pick<TrackOperand, 'intervals' | 'component' | 'inverse'>;
type Operand = Modifiers & { readonly name: string };
type Resolved = { operand: Operand; depth: number };
type Failure = (message: string, span: Span, sourceId: number) => never;

const ruleDirectives = new Set([
  'startshape',
  'linerule',
  'lightrule',
  'camerarule',
  'cameratarget',
]);

interface Reference {
  readonly name: string;
  readonly span: Span;
}

// Only operand syntax is recursive and is bounded by the parser. Named
// dependencies may be arbitrarily deep, so visit those on an explicit stack.
function* references(
  value: TrackOperand | ProfileExpression | SolidExpression | BooleanExpression | BooleanCall,
): Generator<Reference> {
  if ('value' in value) {
    yield* references(value.value);
    return;
  }
  if ('operands' in value) {
    for (const child of value.operands) {
      if (child.kind === 'booleanCall') yield* references(child);
      else yield child;
    }
    return;
  }
  if ('solid' in value) {
    yield { name: value.solid, span: value.solidSpan };
    return;
  }
  if ('profile' in value) {
    yield { name: value.profile, span: value.profileSpan };
    return;
  }
  yield { name: value.track, span: value.trackSpan };
  for (const link of value.links ?? []) yield* references(link.guide);
}

function* orderedBindings(definitions: Map<string, Binding>, rules: Set<string>, fail: Failure) {
  const active = new Set<string>();
  const done = new Set<string>();
  const stack: { binding: Binding; refs: Generator<Reference> }[] = [];
  function enter(binding: Binding) {
    active.add(binding.expr.name);
    stack.push({ binding, refs: references(binding.expr) });
  }

  for (const binding of definitions.values()) {
    if (done.has(binding.expr.name)) continue;
    enter(binding);
    for (let frame = stack.at(-1); frame; frame = stack.at(-1)) {
      const { expr, sourceId } = frame.binding;
      const next = frame.refs.next();
      if (next.done) {
        stack.pop();
        active.delete(expr.name);
        done.add(expr.name);
        yield frame.binding;
        continue;
      }
      const { name, span } = next.value;
      if (done.has(name)) continue;
      if (active.has(name)) fail(`Cyclic rule binding "${name}"`, span, sourceId);
      const child = definitions.get(name);
      if (child) enter(child);
      else if (!rules.has(name)) fail(`Unknown source rule "${name}"`, span, sourceId);
    }
  }
}

function isBinding(item: TopLevel): item is Binding['expr'] {
  return (
    item.kind === 'solidExpression' ||
    item.kind === 'booleanExpression' ||
    item.kind === 'trackExpression' ||
    item.kind === 'profileExpression'
  );
}

/** Flatten track operands and resolve profiles to the original sweep identity. */
export function bindRuleExpressions(
  units: readonly UnitStatement[],
  count: (arg: NumberLiteral | ParamReference, sourceId: number) => number,
  fail: Failure,
  tracks?: Map<string, import('../ir/types.js').RuleIterator>,
): {
  units: readonly UnitStatement[];
  profiles: ReadonlyMap<string, string>;
  profileOperations: ProfileOperation[];
  solidOperations: SolidOperation[];
} {
  const solids = new Set<string>();
  const solidOperations: SolidOperation[] = [];
  const profileOperations: ProfileOperation[] = [];
  const profiles = new Map<string, string>();
  if (!units.some(({ statement }) => isBinding(statement)))
    return { units, profiles, profileOperations, solidOperations };

  const rules = new Set<string>();
  const definitions = new Map<string, Binding>();
  const resolved = new Map<string, Resolved>();
  const helpers: UnitStatement[] = [];
  let nextHelper = 0;
  for (const { statement, sourceId } of units) {
    if (statement.kind === 'rule') rules.add(statement.name);
    if (!isBinding(statement)) continue;
    if (definitions.has(statement.name))
      fail(`Duplicate rule binding "${statement.name}"`, statement.span, sourceId);
    definitions.set(statement.name, { expr: statement, sourceId });
  }

  // Preserve exactly the order expressible inline. In particular, selecting
  // position after inversion differs from inverting just the position.
  function combine(
    source: Operand,
    outer: Pick<RuleIterator, 'name' | 'intervals' | 'component' | 'inverse'>,
    span: Span,
    id: number,
  ): Operand {
    if (
      (outer.intervals && (source.intervals || source.component || source.inverse)) ||
      (outer.component && (source.component || source.inverse)) ||
      (outer.inverse && source.inverse)
    )
      fail(
        `Cannot compose "${outer.name}" here. Use resample, then a component, then inversion, at most once each.`,
        span,
        id,
      );
    return {
      ...source,
      ...(outer.intervals && { intervals: outer.intervals }),
      ...(outer.component && { component: outer.component }),
      ...(outer.inverse && { inverse: true }),
    };
  }

  function applyStage(
    source: Operand,
    stage: Modifiers,
    span: Span,
    id: number,
    name: string,
  ): Operand {
    const { intervals, component, inverse } = stage;
    return combine(
      source,
      {
        name,
        ...(component && { component }),
        ...(inverse && { inverse }),
        ...(intervals && {
          intervals: { kind: 'number', value: count(intervals, id), span: intervals.span },
        }),
      },
      span,
      id,
    );
  }

  function track(name: string, span: Span, id: number) {
    if (solids.has(name)) fail(`Expected a track, found solid "${name}"`, span, id);
    if (profiles.has(name)) fail(`Expected a track, found profile "${name}"`, span, id);
    return resolved.get(name);
  }

  function requireProfile(name: string, span: Span, id: number) {
    if (solids.has(name)) fail(`Expected a profile, found solid "${name}"`, span, id);
    if (resolved.has(name)) fail(`Expected a profile, found track "${name}"`, span, id);
  }

  function resolve(value: TrackOperand, id: number): Resolved {
    const base = track(value.track, value.trackSpan, id);
    let depth = base?.depth ?? 0;
    let operand = applyStage(
      base?.operand ?? { name: value.track },
      value,
      value.trackSpan,
      id,
      value.track,
    );
    for (const link of value.links ?? []) {
      const guide = resolve(link.guide, id);
      const { span, radius } = link;
      depth = 1 + Math.max(depth, guide.depth);
      if (depth > MAX_TRACK_LINKS)
        fail(`Connection depth exceeds ${MAX_TRACK_LINKS} at "${value.track}"`, span, id);

      // Forward live constraints through an ordinary single-rule group.
      // Sequential selection keeps the model's random sequence unchanged.
      const name = `@connect.${nextHelper++}`;
      const connection = {
        ...guide.operand,
        span,
        ...(radius && { radius: radius.kind === 'number' ? radius.value : radius.name }),
      };
      const frame: Shape = {
        kind: 'shape',
        span,
        items: [
          {
            kind: 'command',
            name: 'FRAME',
            span,
            body: { kind: 'shape', items: [], span },
          },
        ],
      };
      helpers.push(
        {
          sourceId: id,
          statement: {
            kind: 'rule',
            name,
            span,
            weight: 1,
            fps: null,
            body: frame,
            iterators: [{ ...operand, mode: 'iterate', span, connections: [connection] }],
          },
        },
        {
          sourceId: id,
          statement: { kind: 'selector', name, strategy: 'sequential', arg: null, span },
        },
      );
      operand = applyStage({ name }, link, span, id, value.track);
    }
    return { operand, depth };
  }

  const depths = new Map<string, number>();
  let nextOperation = 0;
  function solidAlias(name: string, target: string, span: Span, id: number) {
    if (resolved.has(target) || profiles.has(target))
      fail(`Expected a solid source "${target}"`, span, id);
    solids.add(name);
    depths.set(name, depths.get(target) ?? 0);
    solidOperations.push({ name, op: 'solid', operands: [target] });
  }
  function bindCall(value: BooleanCall, id: number, binding?: string): string {
    const index = binding === undefined ? nextOperation++ : 0;
    let domain: boolean | undefined;
    let depth = 1;
    const operands = value.operands.map((operand) => {
      let target: string;
      if (operand.kind === 'booleanCall') target = bindCall(operand, id);
      else if (
        operand.kind === 'solidSource' ||
        (operand.kind === 'profileReference' && solids.has(operand.name))
      ) {
        if (resolved.has(operand.name) || profiles.has(operand.name))
          fail('Expected a solid source', operand.span, id);
        target = operand.name;
      } else {
        requireProfile(operand.name, operand.span, id);
        if (operand.kind === 'profileReference' && !profiles.has(operand.name))
          fail(
            `Expected a profile binding. Use profile(${operand.name}) for a rule`,
            operand.span,
            id,
          );
        target = profiles.get(operand.name) ?? operand.name;
      }
      const solid = operand.kind === 'solidSource' || solids.has(target);
      if (domain !== undefined && domain !== solid)
        fail('Cannot mix solids and profiles', operand.span, id);
      domain = solid;
      depth = Math.max(depth, 1 + (depths.get(target) ?? 0));
      return target;
    });
    if (depth > MAX_PROFILE_DEPTH) fail('Boolean depth limit exceeded', value.span, id);
    const name = binding ?? `@${domain ? 'solid' : 'profile'}.${index}`;
    depths.set(name, depth);
    if (domain) {
      if (value.op === 'xor' || operands.length !== 2)
        fail('Solid operations require binary union, intersect or difference', value.span, id);
      solids.add(name);
      solidOperations.push({ name, op: value.op, operands });
    } else profileOperations.push({ name, op: value.op, operands });
    return name;
  }

  for (const { expr, sourceId } of orderedBindings(definitions, rules, fail)) {
    if (expr.kind === 'booleanExpression') {
      bindCall(expr.value, sourceId, expr.name);
      if (!solids.has(expr.name)) profiles.set(expr.name, expr.name);
      continue;
    }
    if (expr.kind === 'solidExpression') {
      solidAlias(expr.name, expr.solid, expr.solidSpan, sourceId);
      continue;
    }
    if (expr.kind === 'profileExpression') {
      requireProfile(expr.profile, expr.profileSpan, sourceId);
      profiles.set(expr.name, profiles.get(expr.profile) ?? expr.profile);
      continue;
    }
    // A bare alias inherits a binding's kind. A bare procedural rule
    // remains a track, regardless of which commands appear in its body.
    const profile = profiles.get(expr.track);
    if (
      solids.has(expr.track) &&
      !expr.intervals &&
      !expr.component &&
      !expr.inverse &&
      !expr.links
    )
      solidAlias(expr.name, expr.track, expr.trackSpan, sourceId);
    else if (profile && !expr.intervals && !expr.component && !expr.inverse && !expr.links)
      profiles.set(expr.name, profile);
    else {
      const binding = resolve(expr, sourceId);
      resolved.set(expr.name, binding);
      // Capture the qualified operand before aliases disappear from SceneDef.
      if (tracks) {
        const { name, component, inverse, intervals } = binding.operand;
        tracks.set(expr.name, {
          name,
          mode: 'attach',
          ...(component && { component }),
          ...(inverse && { inverse }),
          ...(intervals?.kind === 'number' && { intervals: intervals.value }),
        });
      }
    }
  }

  function requireRule(name: string | undefined, span: Span, id: number) {
    if (name && definitions.has(name))
      fail(`Expected a procedural rule, found binding "${name}"`, span, id);
  }

  function checkShape(shape: Shape, id: number) {
    for (const part of shape.items) {
      if (part.kind === 'command') {
        if (part.sample || !solids.has(part.name)) requireRule(part.name, part.span, id);
        if (part.profile) requireProfile(part.profile, part.span, id);
        requireRule(part.rails?.lower, part.span, id);
        requireRule(part.rails?.upper, part.span, id);
      }
      if ((part.kind === 'repeat' || part.kind === 'command') && part.body)
        checkShape(part.body, id);
    }
  }

  const result: UnitStatement[] = [];
  for (const unit of units) {
    const { statement, sourceId } = unit;
    if (isBinding(statement)) continue;
    if (statement.kind === 'directive' && ruleDirectives.has(statement.name)) {
      const value = statement.values[0];
      if (value?.kind === 'identifier') {
        if (statement.name === 'linerule') requireProfile(value.value, value.span, sourceId);
        else if (statement.name !== 'startshape' || !solids.has(value.value))
          requireRule(value.value, value.span, sourceId);
      }
    }
    if (
      statement.kind === 'rule' ||
      statement.kind === 'isosurface' ||
      statement.kind === 'selector'
    ) {
      if (definitions.has(statement.name))
        fail(`Conflicting rule binding "${statement.name}"`, statement.span, sourceId);
    }
    if (statement.kind !== 'rule') {
      result.push(unit);
      continue;
    }
    checkShape(statement.body, sourceId);
    if (!statement.iterators.length) {
      result.push(unit);
      continue;
    }
    const iterators = statement.iterators.map((item) => {
      const source = track(item.name, item.span, sourceId);
      const connections = item.connections?.map((link) => {
        const guide = track(link.name, link.span, sourceId);
        return guide ? { ...link, ...guide.operand } : link;
      });
      return {
        ...item,
        ...(source && combine(source.operand, item, item.span, sourceId)),
        ...(connections && { connections }),
      };
    });
    result.push({ sourceId, statement: { ...statement, iterators } });
  }
  return { units: result.concat(helpers), profiles, profileOperations, solidOperations };
}
