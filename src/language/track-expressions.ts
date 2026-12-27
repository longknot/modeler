import type {
  NumberLiteral,
  ParamReference,
  RuleIterator,
  Shape,
  TopLevel,
  TrackExpression,
} from './ast.js';
import type { Span } from './token.js';

export interface UnitStatement {
  readonly statement: TopLevel;
  readonly sourceId: number;
}

interface Binding {
  readonly expr: TrackExpression;
  readonly sourceId: number;
}

type Operand = Pick<RuleIterator, 'name' | 'intervals' | 'component' | 'inverse'>;
type Failure = (message: string, span: Span, sourceId: number) => never;

const ruleDirectives = new Set([
  'startshape',
  'linerule',
  'lightrule',
  'camerarule',
  'cameratarget',
]);

/** Eliminate names before lowering, preserving the original iterator's clock and links. */
export function bindTrackExpressions(
  units: readonly UnitStatement[],
  count: (arg: NumberLiteral | ParamReference, sourceId: number) => number,
  fail: Failure,
): readonly UnitStatement[] {
  if (!units.some(({ statement }) => statement.kind === 'trackExpression')) return units;

  const rules = new Set<string>();
  const definitions = new Map<string, Binding>();
  const resolved = new Map<string, Operand>();
  for (const { statement, sourceId } of units) {
    if (statement.kind === 'rule') rules.add(statement.name);
    if (statement.kind !== 'trackExpression') continue;
    if (definitions.has(statement.name))
      fail(`Duplicate track binding "${statement.name}"`, statement.span, sourceId);
    definitions.set(statement.name, { expr: statement, sourceId });
  }

  // Preserve exactly the order expressible inline. In particular, selecting
  // position after inversion differs from inverting just the position.
  function combine(source: Operand, outer: Operand, span: Span, id: number): Operand {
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

  // Each expression has one dependency. Walk to a concrete rule or a
  // resolved prefix and unwind iteratively, so long chains stay linear.
  for (const name of definitions.keys()) {
    if (resolved.has(name)) continue;
    const pending: Binding[] = [];
    const visiting = new Set<string>();
    let current = name;
    while (!resolved.has(current)) {
      const binding = definitions.get(current);
      if (!binding) break;
      const { expr, sourceId } = binding;
      visiting.add(current);
      pending.push(binding);
      if (visiting.has(expr.track))
        fail(`Cyclic track binding "${expr.track}"`, expr.trackSpan, sourceId);
      if (!rules.has(expr.track) && !definitions.has(expr.track))
        fail(`Unknown source track "${expr.track}"`, expr.trackSpan, sourceId);
      current = expr.track;
    }
    let operand: Operand = resolved.get(current) ?? { name: current };
    for (const { expr, sourceId } of pending.reverse()) {
      const { intervals, component, inverse } = expr;
      operand = combine(
        operand,
        {
          name: expr.track,
          ...(component && { component }),
          ...(inverse && { inverse }),
          ...(intervals && {
            intervals: { kind: 'number', value: count(intervals, sourceId), span: intervals.span },
          }),
        },
        expr.span,
        sourceId,
      );
      resolved.set(expr.name, operand);
    }
  }

  function requireRule(name: string | undefined, span: Span, id: number) {
    if (name && definitions.has(name))
      fail(`Track binding "${name}" may only be used as an iterator operand`, span, id);
  }

  function checkShape(shape: Shape, id: number) {
    for (const part of shape.items) {
      if (part.kind === 'command') {
        requireRule(part.name, part.span, id);
        requireRule(part.profile, part.span, id);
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
    if (statement.kind === 'trackExpression') continue;
    if (statement.kind === 'directive' && ruleDirectives.has(statement.name)) {
      const value = statement.values[0];
      if (value?.kind === 'identifier') requireRule(value.value, value.span, sourceId);
    }
    if (
      statement.kind === 'rule' ||
      statement.kind === 'isosurface' ||
      statement.kind === 'selector'
    ) {
      if (definitions.has(statement.name))
        fail(`Conflicting track binding "${statement.name}"`, statement.span, sourceId);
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
      for (const link of item.connections ?? []) requireRule(link.name, link.span, sourceId);
      const operand = resolved.get(item.name);
      return operand ? { ...item, ...combine(operand, item, item.span, sourceId) } : item;
    });
    result.push({ sourceId, statement: { ...statement, iterators } });
  }
  return result;
}
