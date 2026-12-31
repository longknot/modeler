import type { MaterialPatch } from '../materials/index.js';
export type { Displacement, MaterialPatch, SurfaceMaterial } from '../materials/index.js';
export const IR_VERSION = 1;

export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];
export type Quat = readonly [number, number, number, number];

export type LiveValue = number | Quat;
export type ParamValue = LiveValue | boolean | string;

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

export const PROFILE_OPERATORS = ['union', 'intersect', 'difference', 'xor'] as const;
export type ProfileOperator = (typeof PROFILE_OPERATORS)[number];
export const MAX_PROFILE_DEPTH = 64;
export interface ProfileOperation {
  readonly name: string;
  readonly op: ProfileOperator;
  readonly operands: readonly string[];
}
export interface SolidOperation {
  readonly name: string;
  readonly op: 'solid' | Exclude<ProfileOperator, 'xor'>;
  readonly operands: readonly string[];
}
export interface SceneDef {
  readonly solidOperations?: readonly SolidOperation[];
  readonly profileOperations?: readonly ProfileOperation[];
  readonly rules: readonly Rule[];
  readonly selectors: readonly Selector[];
  readonly settings: Settings;
  readonly sources: readonly SourceTableEntry[];
  readonly paramValues?: Readonly<Record<string, ParamValue>>;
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
  readonly iterators: readonly RuleIterator[];
  readonly fps: number | null;
  readonly body: Shape;
  readonly source?: SourceRef;
}

export const TRACK_COMPONENTS = ['rotation', 'position', 'scale', 'color', 'weight'] as const;
export type TrackComponent = (typeof TRACK_COMPONENTS)[number];

interface TrackInput {
  readonly intervals?: number;
  readonly component?: TrackComponent;
  readonly inverse?: boolean;
  readonly name: string;
}

export interface SurfaceProjection {
  readonly target: string;
  /** Tilt local +Y onto the hit triangle's winding normal. */
  readonly alignNormal?: true;
  readonly direction?: Vec3;
}

export interface RuleIterator extends TrackInput {
  readonly projection?: SurfaceProjection;
  readonly connections?: readonly (TrackInput & { readonly radius?: number })[];
  readonly mode: 'attach' | 'iterate';
}

export interface Selector {
  readonly kind: 'selector';
  readonly name: string;
  readonly strategy: string;
  readonly arg: string | null;
  readonly source?: SourceRef;
}

export interface Settings {
  readonly fov?: number;
  readonly fovParam?: string;
  readonly angleMode: string;
  readonly startshape: string | null;
  readonly minsize: number | null;
  readonly duration: number | null;
  readonly fps: number | null;
  readonly maxiter: number | null;
  readonly lightRule: string | null;
  readonly cameraTarget: string | null;
  readonly background: Vec3 | Vec4 | null;
  readonly hashsize: number | null;
  readonly cellsize: number | null;
  readonly center: boolean;
  readonly normal: Vec3 | null;
  readonly linerule: string | null;
  readonly camerarule: string | null;
  readonly rigidchecks?: 'strict' | 'relaxed';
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

export type ShapeItem = Transform | Repeat | CommandInvocation;

export interface Repeat {
  readonly kind: 'repeat';
  readonly continuation?: boolean;
  readonly iterations: number;
  readonly total: number;
  readonly includeZero: boolean;
  readonly transforms: readonly Transform[];
  readonly body: Shape;
  readonly source?: SourceRef;
}

export type Transform = ScalarTransform | QuaternionTransform;

export interface QuaternionTransform {
  readonly kind: 'transform';
  readonly key: 'q';
  readonly value: Quat;
  readonly live: { readonly name: string };
  readonly unit: null;
  readonly source?: SourceRef;
}

export function isQuaternionTransform(transform: Transform): transform is QuaternionTransform {
  return transform.key === 'q';
}

export interface ScalarTransform {
  readonly live?: {
    readonly name: string;
    readonly min: number;
    readonly max: number;
    readonly angleMode: string | null;
  };
  readonly kind: 'transform';
  readonly key: string;
  readonly value: number;
  readonly unit: string | null;
  readonly source?: SourceRef;
}

export interface CommandInvocation {
  readonly sample?: { readonly offset: number; readonly reverse: boolean };
  readonly bezier?: readonly [
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    segments: number,
  ];
  readonly bevel?: {
    readonly width: number;
    readonly depth: number;
    readonly segments: number;
    readonly permissive?: boolean;
    readonly edgecollapse?: boolean;
    readonly miterlimit?: number;
  };
  readonly material?: MaterialPatch;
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
  readonly material?: MaterialPatch | undefined;
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone?: number;
}

export interface CommandStream {
  readonly solidOperations?: readonly SolidOperation[];
  readonly solidSources?: readonly { readonly name: string; readonly stream: CommandStream }[];
  readonly irVersion: 1;
  readonly commands: readonly Command[];
  readonly lights?: readonly Light[];
  readonly camera?: CameraPose;
  readonly lineProfile?: LineProfile;
  readonly lineProfiles?: Readonly<Record<string, LineProfile>>;
}

export interface Light {
  /** Spherical emitter radius; absent means point light. */
  readonly radius?: number;
  readonly position: Vec3;
  readonly color: Vec3;
}

export interface CameraPose {
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly target?: Vec3;
}

export interface LineProfilePoint {
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly color: Vec4;
  readonly weight: Vec4;
}

export interface LineProfileContour {
  readonly points: readonly LineProfilePoint[];
  readonly closed: boolean;
}

export interface LineProfile {
  /** Exterior offsets in contours, for generated planar regions only. */
  readonly polygonStarts?: readonly number[];
  readonly bevel?: {
    readonly width: number;
    readonly depth: number;
    readonly segments: number;
    readonly permissive?: boolean;
    readonly edgecollapse?: boolean;
    readonly miterlimit?: number;
  };
  readonly contours?: readonly LineProfileContour[];
  readonly points: readonly LineProfilePoint[];
  readonly closed: boolean;
  readonly cap: boolean;
}

export type Command =
  | { readonly kind: 'solid'; readonly name: string; readonly frame: Frame }
  | { readonly kind: 'mesh'; readonly name: string; readonly frame: Frame }
  | { readonly kind: 'ball'; readonly frame: Frame }
  | { readonly kind: 'vertex'; readonly frame: Frame }
  | {
      readonly kind: 'segment';
      readonly from: Frame;
      readonly to: Frame;
      readonly command?: string;
      readonly path?: number;
      readonly profile?: string;
      readonly glyphs?: {
        readonly font: string;
        readonly text: string;
        readonly tolerance: number;
      };
    }
  | {
      readonly kind: 'isosurface';
      readonly name: string;
      readonly frame: Frame;
    };
