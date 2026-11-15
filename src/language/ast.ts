import type { ExprNode } from './expression.js';
import type { Span } from './token.js';

export interface Program {
  readonly kind: 'program';
  readonly statements: readonly TopLevel[];
  readonly span: Span;
}

export type TopLevel = Rule | Selector | Directive | Isosurface | Import | Param | Preset;

export interface Rule {
  readonly kind: 'rule';
  readonly name: string;
  readonly weight: number;
  /** Present when the weight is a `$name` parameter reference. */
  readonly weightParam?: string;
  readonly body: Shape;
  readonly span: Span;
}

export interface Shape {
  readonly kind: 'shape';
  readonly items: readonly ShapeItem[];
  readonly span: Span;
}

export type ShapeItem = Transform | Command;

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
  readonly kind: 'command';
  readonly name: string;
  readonly body: Shape | null;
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
  readonly kind: 'param';
  readonly name: string;
  readonly paramType: string;
  readonly defaultValue: ParamLiteral;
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
