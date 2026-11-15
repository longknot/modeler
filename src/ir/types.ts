export const IR_VERSION = 1;

export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];
export type Quat = readonly [number, number, number, number];

export interface Document {
  readonly irVersion: 1;
  readonly scene: SceneDef;
}

export interface SourceTableEntry {
  readonly id: number;
  readonly uri: string | null;
  readonly length: number;
  readonly hash: string | null;
}

export interface SourceRef {
  readonly sourceId: number;
  readonly start: number;
  readonly end: number;
  readonly line: number;
  readonly column: number;
}

export interface SceneDef {
  readonly rules: readonly Rule[];
  readonly selectors: readonly Selector[];
  readonly settings: Settings;
  readonly sources: readonly SourceTableEntry[];
  readonly paramValues?: Readonly<Record<string, number | boolean | string>>;
}

export interface Rule {
  readonly kind: 'rule';
  readonly name: string;
  readonly weight: number;
  readonly body: Shape;
  readonly source?: SourceRef;
}

export interface Selector {
  readonly kind: 'selector';
  readonly name: string;
  readonly strategy: string;
  readonly arg: string | null;
  readonly source?: SourceRef;
}

export interface Settings {
  readonly angleMode: string;
  readonly startshape: string | null;
  readonly minsize: number | null;
  readonly duration: number | null;
  readonly background: Vec3 | Vec4 | null;
  readonly hashsize: number | null;
  readonly cellsize: number | null;
  readonly center: boolean;
  readonly normal: Vec3 | null;
  readonly linerule: string | null;
  readonly camerarule: string | null;
  readonly evalmode: 'bfs' | 'dfs' | null;
  readonly wrapmode: 'none' | 'repeat' | 'clamp' | null;
  readonly uniforms: readonly UniformDef[];
  readonly isosurfaces: readonly IsosurfaceDef[];
}

export interface UniformDef {
  readonly name: string;
  readonly index: number | null;
  readonly values: readonly number[];
  readonly source?: SourceRef;
}

export interface IsosurfaceDef {
  readonly kind: 'isosurface';
  readonly name: string;
  readonly properties: readonly IsoProperty[];
  readonly source?: SourceRef;
}

export type IsoProperty = AxisRange | FunctionProperty;

export interface AxisRange {
  readonly kind: 'axis-range';
  readonly axis: 'x' | 'y' | 'z' | 'xyz';
  readonly min: number;
  readonly max: number;
  readonly resolution: number;
}

export interface FunctionProperty {
  readonly kind: 'function';
  readonly expression: IrExpression;
}

export interface Shape {
  readonly kind: 'shape';
  readonly items: readonly ShapeItem[];
  readonly source?: SourceRef;
}

export type ShapeItem = Transform | CommandInvocation;

export interface Transform {
  readonly kind: 'transform';
  readonly key: string;
  readonly value: number;
  readonly unit: string | null;
  readonly source?: SourceRef;
}

export interface CommandInvocation {
  readonly kind: 'command';
  readonly name: string;
  readonly body: Shape | null;
  readonly source?: SourceRef;
}

export type IrExpression =
  | IrNumberExpression
  | IrVariableExpression
  | IrUnaryExpression
  | IrBinaryExpression
  | IrCallExpression;

export interface IrNumberExpression {
  readonly kind: 'number';
  readonly value: number;
}

export interface IrVariableExpression {
  readonly kind: 'variable';
  readonly name: 'x' | 'y' | 'z';
}

export interface IrUnaryExpression {
  readonly kind: 'unary';
  readonly operator: '+' | '-';
  readonly operand: IrExpression;
}

export interface IrBinaryExpression {
  readonly kind: 'binary';
  readonly operator: '+' | '-' | '*' | '/' | '%' | '^';
  readonly left: IrExpression;
  readonly right: IrExpression;
}

export interface IrCallExpression {
  readonly kind: 'call';
  readonly name: string;
  readonly args: readonly IrExpression[];
}

export interface Frame {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone?: number;
}

export interface CommandStream {
  readonly irVersion: 1;
  readonly commands: readonly Command[];
}

export type Command =
  | { readonly kind: 'vertex'; readonly frame: Frame }
  | {
      readonly kind: 'segment';
      readonly from: Frame;
      readonly to: Frame;
      readonly command?: string;
    }
  | { readonly kind: 'isosurface'; readonly name: string; readonly frame: Frame };
