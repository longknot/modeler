import type { Frame } from '../../ir/index.js';
import type { IntermediateGeometry } from '../intermediate.js';
import type { GeometryBuffers } from '../types.js';
import type { Result } from './exact.js';
import type { SolidOperation } from './selection.js';

export type SolidKernel = 'native' | 'manifold';
/** Return a new Manifold module before setup. Reuse this function to share initialization. */
export type ManifoldLoader = () => Promise<unknown>;

export interface SolidSession<T> {
  prepareSolid(mesh: IntermediateGeometry): Result<T>;
  combineSolids(op: SolidOperation, a: T, b: T): Result<T>;
  solidBuffers(s: T, frame: Frame): Result<GeometryBuffers>;
  dispose?(): void;
}
