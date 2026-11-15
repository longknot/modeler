import type { IrExpression, IsosurfaceDef, SourceRef } from '../ir/index.js';

export type Vec3 = readonly [number, number, number];

export interface FieldBounds {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface ScalarField {
  readonly bounds: FieldBounds;
  readonly resolution: readonly [number, number, number];
  valueAt(x: number, y: number, z: number): number;
  gradientAt(x: number, y: number, z: number): Vec3;
}

export interface IsosurfaceMesh {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
}

export interface IsoDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly source?: SourceRef;
}

export type IsoResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly [] }
  | { readonly ok: false; readonly value: null; readonly diagnostics: readonly IsoDiagnostic[] };

export type PrimitiveName =
  | 'sphere'
  | 'torus'
  | 'roundcube'
  | 'icosahedron'
  | 'virus'
  | 'doubleGyroid';

export interface ExpressionFieldOptions {
  readonly bounds?: FieldBounds;
  readonly resolution?: readonly [number, number, number];
}

export type IsoExpression = IrExpression;
export type IsoDefinition = IsosurfaceDef;
