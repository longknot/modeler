import { ModelerError } from '../api/errors.js';
import { type SurfaceIndex, createSurfaceIndex } from '../api/surface.js';
import { type GeometryBuffers, type GeometryOptions, buildGeometry } from '../geometry/index.js';
import { initialized } from '../geometry/solids/manifold.js';
import type { CommandStream, SurfaceProjection } from '../ir/index.js';
import { fail } from './errors.js';
import type { MutableFrame } from './frame.js';

export interface ProjectionCapture {
  readonly names: ReadonlySet<string>;
  readonly targets: Map<string, GeometryBuffers>;
}

/** One compilation owns these detached, time-zero triangle indices. */
export class ProjectionTargets {
  private readonly indices = new Map<string, SurfaceIndex>();

  constructor(
    private readonly geometry: GeometryOptions,
    private readonly capture?: ProjectionCapture,
  ) {}

  resolve(target: string, evaluate: () => CommandStream): SurfaceIndex {
    const cached = this.indices.get(target);
    if (cached) return cached;
    const stream = evaluate();
    const loader = this.geometry.loadManifold;
    if (loader && stream.solidSources?.length && !initialized(loader))
      fail('API-E008', 'Projection target requires Manifold initialization', target);
    const result = buildGeometry(stream, this.geometry);
    if (!result.ok) {
      const error = result.diagnostics[0];
      fail(error?.code ?? 'GEO-E004', error?.message ?? 'Invalid projection geometry', target);
    }
    const index = createSurfaceIndex(result.buffers);
    this.indices.set(target, index);
    // The index owns its position copy. Transfer the isolated build to the
    // headless result only for requested targets, without another mesh build.
    if (this.capture?.names.has(target)) this.capture.targets.set(target, result.buffers);
    return index;
  }
}

export function projectSite(
  frame: MutableFrame,
  index: SurfaceIndex,
  projection: SurfaceProjection,
): boolean {
  const { direction, target } = projection;
  try {
    const hit = direction
      ? index.raycast({ origin: frame.position, direction })
      : index.closestPoint(frame.position);
    if (!hit) return false;
    frame.position = [...hit.position];
    // Dynamic sites are already sampled. Replaying the input program would
    // restore the unprojected origin when the caller inspects an anchor.
    if (frame.program) frame.program = undefined;
    return true;
  } catch (error) {
    if (error instanceof ModelerError) fail(error.code, error.message, target);
    throw error;
  }
}
