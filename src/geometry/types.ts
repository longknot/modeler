export interface GeometryBuffers {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Float32Array;
  readonly weights: Float32Array;
  readonly bones: Uint16Array;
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
