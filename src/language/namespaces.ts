import { standaloneAnchor } from '../ir/anchors.js';
import type {
  BooleanCall,
  Material,
  NumberLiteral,
  ParamReference,
  Rule,
  Shape,
  ShapeItem,
  TopLevel,
  TrackOperand,
  Transform,
} from './ast.js';
import { V1_COMMANDS } from './parser.js';
import type { Span } from './token.js';

type Conflict = (message: string, span: Span, sourceId: number) => never;

/** Flat imports share this object. Collect names before binding forward references. */
export class ModuleScope {
  private readonly aliases = new Set<string>();
  private readonly drawables = new Set<string>();
  private profile?: string;

  constructor(readonly prefix = '') {}

  child(alias: string, span: Span, id: number, fail: Conflict): ModuleScope {
    if (this.aliases.has(alias)) fail(`Duplicate import alias "${this.prefix}${alias}"`, span, id);
    this.aliases.add(alias);
    return new ModuleScope(`${this.prefix}${alias}.`);
  }

  declare(item: TopLevel): void {
    if (item.kind === 'rule' || item.kind === 'isosurface') this.drawables.add(item.name);
    if (item.kind === 'directive' && item.name === 'linerule') {
      const value = item.values[0];
      if (value?.kind === 'identifier') this.profile = this.prefix + value.value;
    }
  }

  bind(item: TopLevel, id: number, root: ModuleScope, fail: Conflict): TopLevel | null {
    if (item.kind === 'import') return null;
    if (item.kind === 'directive') return this.prefix ? null : item;
    const head = item.name.split('.', 1)[0];
    if (head && this.aliases.has(head))
      fail(
        `Declaration "${item.name}" conflicts with import alias "${this.prefix}${head}"`,
        item.span,
        id,
      );
    if (!this.prefix) return item;
    const name = this.prefix + item.name;
    switch (item.kind) {
      case 'param':
      case 'selector':
      case 'isosurface':
        return { ...item, name };
      case 'booleanExpression':
        return { ...item, name, value: this.booleanCall(item.value) };
      case 'solidExpression':
        return { ...item, name, solid: this.prefix + item.solid };
      case 'profileExpression':
        return { ...item, name, profile: this.prefix + item.profile };
      case 'trackExpression':
        return { ...item, name, ...this.operand(item) };
      case 'preset':
        return {
          ...item,
          name,
          assignments: item.assignments.map((a) => ({ ...a, name: this.prefix + a.name })),
        };
      case 'materialDeclaration':
        return {
          ...item,
          name,
          ...(item.parent && {
            parent: { ...item.parent, value: this.prefix + item.parent.value },
          }),
          body: this.material(item.body),
        };
      case 'rule':
        return this.rule(item, (name, span) => {
          if (root.drawables.has(name))
            fail(
              `Built-in "${name}" in ${this.prefix}${item.name} conflicts with a root declaration`,
              span,
              id,
            );
        });
    }
  }

  private booleanCall(value: BooleanCall): BooleanCall {
    return {
      ...value,
      operands: value.operands.map((operand) =>
        operand.kind === 'booleanCall'
          ? this.booleanCall(operand)
          : { ...operand, name: this.prefix + operand.name },
      ),
    };
  }

  private operand(value: TrackOperand): TrackOperand {
    return {
      track: this.prefix + value.track,
      trackSpan: value.trackSpan,
      ...(value.component && { component: value.component }),
      ...(value.inverse && { inverse: value.inverse }),
      ...(value.intervals && { intervals: this.numeric(value.intervals) }),
      ...(value.links && {
        links: value.links.map((link) => ({
          ...link,
          guide: this.operand(link.guide),
          ...(link.radius && { radius: this.numeric(link.radius) }),
          ...(link.intervals && { intervals: this.numeric(link.intervals) }),
        })),
      }),
    };
  }

  private numeric = (value: NumberLiteral | ParamReference): NumberLiteral | ParamReference =>
    value.kind === 'paramref' ? { ...value, name: this.prefix + value.name } : value;

  private transform = (item: Transform): Transform =>
    item.param === undefined ? item : { ...item, param: this.prefix + item.param };

  private material(item: Material): Material {
    return {
      ...item,
      ...(item.reference && {
        reference: { ...item.reference, value: this.prefix + item.reference.value },
      }),
      properties: item.properties.map((p) => ({ ...p, values: p.values.map(this.numeric) })),
    };
  }

  private rule(item: Rule, checkBuiltin: (name: string, span: Span) => void): Rule {
    const prefix = this.prefix;
    const shape = (body: Shape): Shape => ({ ...body, items: body.items.map(bind) });
    const bind = (part: ShapeItem): ShapeItem => {
      switch (part.kind) {
        case 'transform':
          return this.transform(part);
        case 'material':
          return this.material(part);
        case 'repeat':
          return {
            ...part,
            ...(part.countParam && { countParam: prefix + part.countParam }),
            ...(part.totalParam && { totalParam: prefix + part.totalParam }),
            transforms: part.transforms.map(this.transform),
            body: shape(part.body),
          };
        case 'command': {
          const upper = part.name.toUpperCase();
          const builtin = !part.sample && !this.drawables.has(part.name) && V1_COMMANDS.has(upper);
          if (builtin) checkBuiltin(part.name, part.span);
          const profile =
            part.profile !== undefined
              ? prefix + part.profile
              : builtin && (upper === 'LINETO' || upper === 'ALINETO')
                ? this.profile
                : undefined;
          return {
            ...part,
            name: builtin || standaloneAnchor(part) ? part.name : prefix + part.name,
            body: part.body && shape(part.body),
            ...(profile !== undefined && { profile }),
            ...(part.sample && {
              sample: { ...part.sample, offset: this.numeric(part.sample.offset) },
            }),
            ...(part.bezier && { bezier: part.bezier.map(this.numeric) }),
            ...(part.rails && {
              rails: { lower: prefix + part.rails.lower, upper: prefix + part.rails.upper },
            }),
          };
        }
      }
    };
    return {
      ...item,
      name: prefix + item.name,
      ...(item.weightParam && { weightParam: prefix + item.weightParam }),
      ...(item.fpsParam && { fpsParam: prefix + item.fpsParam }),
      iterators: item.iterators.map((track) => ({
        ...track,
        name: prefix + track.name,
        ...(track.projection && {
          projection: { ...track.projection, target: prefix + track.projection.target },
        }),
        ...(track.intervals && { intervals: this.numeric(track.intervals) }),
        ...(track.connections && {
          connections: track.connections.map((link) => ({
            ...link,
            name: prefix + link.name,
            ...(typeof link.radius === 'string' && { radius: prefix + link.radius }),
          })),
        }),
      })),
      body: shape(item.body),
    };
  }
}
