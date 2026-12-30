import type { ProfileOperator, SurfaceProjection, TrackComponent } from '../ir/types.js';
import type { ExprNode } from './expression.js';
import type { Span } from './token.js';

export interface Program {
  readonly kind: 'program';
  readonly statements: readonly TopLevel[];
  readonly span: Span;
}

export type TopLevel =
  | Rule
  | TrackExpression
  | ProfileExpression
  | SolidExpression
  | BooleanExpression
  | Selector
  | Directive
  | Isosurface
  | Import
  | Param
  | Preset
  | MaterialDeclaration;

export interface MaterialDeclaration {
  readonly kind: 'materialDeclaration';
  readonly name: string;
  readonly nameSpan: Span;
  readonly parent?: IdentifierLiteral;
  readonly body: Material;
  readonly span: Span;
}

interface TrackModifiers {
  readonly intervals?: NumberLiteral | ParamReference;
  readonly component?: TrackComponent;
  readonly inverse?: true;
}

/** Modifiers on each link apply after solving that link. */
export interface TrackOperand extends TrackModifiers {
  readonly track: string;
  readonly trackSpan: Span;
  readonly links?: readonly (TrackModifiers & {
    readonly guide: TrackOperand;
    readonly radius?: NumberLiteral | ParamReference;
    readonly span: Span;
  })[];
}

export type BooleanOperand =
  | BooleanCall
  | {
      readonly kind: 'profileReference' | 'profileSource' | 'solidSource';
      readonly name: string;
      readonly span: Span;
    };
export interface BooleanCall {
  readonly kind: 'booleanCall';
  readonly op: ProfileOperator;
  readonly operands: readonly BooleanOperand[];
  readonly span: Span;
}
export interface BooleanExpression {
  readonly kind: 'booleanExpression';
  readonly name: string;
  readonly value: BooleanCall;
  readonly span: Span;
}

export interface SolidExpression {
  readonly kind: 'solidExpression';
  readonly name: string;
  readonly solid: string;
  readonly solidSpan: Span;
  readonly span: Span;
}

export interface ProfileExpression {
  readonly kind: 'profileExpression';
  readonly name: string;
  readonly profile: string;
  readonly profileSpan: Span;
  readonly span: Span;
}

export interface TrackExpression extends TrackOperand {
  readonly kind: 'trackExpression';
  readonly name: string;
  readonly span: Span;
}

export interface Rule {
  readonly cyclic?: true;
  /** Absolute seconds aligned with transform-only FRAME items on spline rules. */
  readonly splineTimes?: readonly number[];
  readonly shared?: true;
  readonly animationMode?: 'rigid' | 'dynamic';
  readonly kind: 'rule';
  readonly name: string;
  readonly weight: number;
  /** Present when the weight is a `$name` parameter reference. */
  readonly weightParam?: string;
  readonly iterators: readonly RuleIterator[];
  readonly fps: number | null;
  /** Present when the `fps` value is a `$name` parameter reference. */
  readonly fpsParam?: string;
  readonly body: Shape;
  readonly span: Span;
}

export interface RuleIterator {
  readonly projection?: SurfaceProjection;
  readonly intervals?: NumberLiteral | ParamReference;
  readonly component?: TrackComponent;
  readonly connections?: readonly (TrackModifiers & {
    readonly name: string;
    readonly radius?: number | string;
    readonly span: Span;
  })[];
  readonly inverse?: boolean;
  readonly name: string;
  readonly mode: 'attach' | 'iterate';
  readonly span: Span;
}

export interface Shape {
  readonly kind: 'shape';
  readonly items: readonly ShapeItem[];
  readonly span: Span;
}

export type ShapeItem = Transform | Repeat | Command | Material;

export interface Material {
  readonly kind: 'material';
  readonly reference?: IdentifierLiteral;
  readonly properties: readonly {
    readonly name: string;
    readonly values: readonly (NumberLiteral | ParamReference)[];
    readonly text?: string;
    readonly span: Span;
  }[];
  readonly span: Span;
}

export interface Repeat {
  readonly kind: 'repeat';
  readonly continuation?: boolean;
  /** Null when the source used the `/total` form without a count. */
  readonly count: number | null;
  /** Present when the count is a `$name` parameter reference. */
  readonly countParam?: string;
  readonly total: number;
  /** Present when the total is a `$name` parameter reference. */
  readonly totalParam?: string;
  readonly includeZero: boolean;
  readonly transforms: readonly Transform[];
  readonly body: Shape;
  readonly span: Span;
}

export interface Transform {
  readonly kind: 'transform';
  readonly key: string;
  readonly value: number;
  /** Present when the value is a `$name` parameter reference. */
  readonly param?: string;
  /** Angle mode at the declaration site, for resolving rotation references. */
  readonly paramAngleMode?: string;
  readonly unit: string | null;
  readonly span: Span;
}

export interface Command {
  readonly sample?: { readonly offset: NumberLiteral | ParamReference; readonly reverse: boolean };
  /** Two control pairs, endpoint and optional segment count, in source order. */
  readonly bezier?: readonly (NumberLiteral | ParamReference)[];
  readonly bevel?: {
    readonly width: number;
    readonly depth: number;
    readonly segments: number;
    readonly permissive?: boolean;
    readonly edgecollapse?: boolean;
    readonly miterlimit?: number;
  };
  readonly kind: 'command';
  readonly continuation?: boolean;
  readonly name: string;
  readonly body: Shape | null;
  readonly profile?: string;
  readonly anchor?: string;
  readonly mesh?: string;
  readonly glyphs?: {
    readonly font: string;
    readonly text: string;
    readonly tolerance: number;
  };
  readonly rails?: { readonly lower: string; readonly upper: string };
  readonly uvrect?: readonly [number, number, number, number];
  readonly span: Span;
}

export interface Selector {
  readonly kind: 'selector';
  readonly name: string;
  readonly strategy: string;
  readonly arg: string | null;
  readonly span: Span;
}

export interface Directive {
  readonly kind: 'directive';
  readonly name: string;
  readonly values: readonly DirectiveValue[];
  readonly span: Span;
}

export type DirectiveValue = IdentifierValue | NumberValue | ArrayRef | ParamReference;

export interface IdentifierValue {
  readonly kind: 'identifier';
  readonly value: string;
  readonly span: Span;
}

export interface NumberValue {
  readonly kind: 'number';
  readonly value: number;
  readonly span: Span;
}

export interface ArrayRef {
  readonly kind: 'arrayref';
  readonly name: string;
  readonly index: number;
  readonly span: Span;
}

export interface ParamReference {
  readonly kind: 'paramref';
  readonly name: string;
  readonly span: Span;
}

export interface Isosurface {
  readonly kind: 'isosurface';
  readonly name: string;
  readonly properties: readonly IsoProperty[];
  readonly span: Span;
}

export type IsoProperty = AxisRange | FunctionProperty;

export type AxisName = 'x' | 'y' | 'z' | 'xyz';

export interface AxisRange {
  readonly kind: 'axis-range';
  readonly axis: AxisName;
  readonly min: number;
  readonly max: number;
  readonly resolution: number;
  readonly span: Span;
}

export interface FunctionProperty {
  readonly kind: 'function';
  readonly expression: ExprNode;
  readonly span: Span;
}

export interface Import {
  readonly kind: 'import';
  readonly spec: string;
  readonly alias?: string;
  readonly span: Span;
}

export type ParamType = 'int' | 'float' | 'bool' | 'enum';

export type ParamLiteral = NumberLiteral | BooleanLiteral | IdentifierLiteral;

export interface NumberLiteral {
  readonly kind: 'number';
  readonly value: number;
  readonly span: Span;
}

export interface BooleanLiteral {
  readonly kind: 'boolean';
  readonly value: boolean;
  readonly span: Span;
}

export interface IdentifierLiteral {
  readonly kind: 'identifier';
  readonly value: string;
  readonly span: Span;
}

export interface Param {
  readonly live?: true;
  readonly kind: 'param';
  readonly name: string;
  readonly paramType: string;
  readonly defaultValue: ParamLiteral | null;
  readonly min: number | null;
  readonly max: number | null;
  readonly items: readonly string[] | null;
  readonly span: Span;
}

export interface ParamAssignment {
  readonly name: string;
  readonly value: ParamLiteral;
  readonly span: Span;
}

export interface Preset {
  readonly kind: 'preset';
  readonly name: string;
  readonly assignments: readonly ParamAssignment[];
  readonly span: Span;
}
