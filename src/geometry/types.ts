import type { SurfaceMaterial } from '../materials/index.js';
import type { MeshResources } from '../meshes/index.js';
import type { HeightMaps } from './height-map.js';
import type { AnalyticPrimitive } from './primitives.js';
export interface GeometryBuffers {
  readonly materials?: readonly SurfaceMaterial[];
  readonly materialIds?: Uint32Array;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly weights: Float32Array;
  readonly bones: Uint16Array;
  readonly primitives?: readonly AnalyticPrimitive[];
}

import type { IsosurfaceDef } from '../ir/index.js';

export interface GeometryOptions {
  readonly loadManifold?: import('./solids/kernel.js').ManifoldLoader;
  readonly meshes?: MeshResources;
  readonly heightMaps?: HeightMaps;
  readonly isosurfaces?: readonly IsosurfaceDef[];
}

export interface GeometryDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly commandIndex?: number;
}

export type GeometryResult =
  | {
      readonly ok: true;
      readonly buffers: GeometryBuffers;
      readonly diagnostics: readonly [];
    }
  | {
      readonly ok: false;
      readonly buffers: null;
      readonly diagnostics: readonly GeometryDiagnostic[];
    };
