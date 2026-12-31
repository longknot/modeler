import { ModelerError } from '../api/errors.js';
import { type SurfaceIndex, createSurfaceIndex } from '../api/surface.js';
import { type GeometryBuffers, type GeometryOptions, buildGeometry } from '../geometry/index.js';
import { initialized } from '../geometry/solids/manifold.js';
import type { CommandStream, SurfaceProjection, Vec3 } from '../ir/index.js';
import { ORIENTATION_EPSILON, rotateVector } from '../math/quaternions.js';
import { fail } from './errors.js';
import { type MutableFrame, applyRotation } from './frame.js';

export interface ProjectionCapture {
  readonly names: ReadonlySet<string>;
  readonly targets: Map<string, GeometryBuffers>;
}

function buildTarget(target: string, stream: CommandStream, geometry: GeometryOptions) {
  const loader = geometry.loadManifold;
  if (loader && stream.solidSources?.length && !initialized(loader))
    fail('API-E008', 'Projection target requires Manifold initialization', target);
  const result = buildGeometry(stream, geometry);
  if (!result.ok) {
    const error = result.diagnostics[0];
    fail(error?.code ?? 'GEO-E004', error?.message ?? 'Invalid projection geometry', target);
  }
  return result.buffers;
}

/** Long-lived models retain isolated targets independently of any one
 * traversal. Indexing and geometry copying are separate demands. */
export class SurfaceCache {
  private readonly meshes = new Map<string, GeometryBuffers>();
  private readonly indices = new Map<string, SurfaceIndex>();
  constructor(private readonly geometry: GeometryOptions) {}

  mesh(name: string, evaluate: () => CommandStream) {
    const cached = this.meshes.get(name);
    if (cached) return cached;
    const buffers = buildTarget(name, evaluate(), this.geometry);
    this.meshes.set(name, buffers);
    return buffers;
  }

  index(name: string, evaluate: () => CommandStream, beforeBuild?: () => void) {
    let index = this.indices.get(name);
    if (!index) {
      // Reject malformed host queries before paying for the first index.
      // Subsequent calls validate directly in the existing SurfaceIndex.
      beforeBuild?.();
      index = createSurfaceIndex(this.mesh(name, evaluate));
      this.indices.set(name, index);
    }
    return index;
  }
}

/** Capture belongs to a single sample, even when its index is shared. */
export class ProjectionTargets {
  private readonly indices = new Map<string, SurfaceIndex>();

  constructor(
    private readonly geometry: GeometryOptions,
    private readonly capture?: ProjectionCapture,
    private readonly shared?: SurfaceCache,
  ) {}

  resolve(target: string, evaluate: () => CommandStream): SurfaceIndex {
    const cached = this.indices.get(target);
    if (cached) return cached;
    const shared = this.shared;
    const capture = this.capture?.names.has(target) ? this.capture.targets : undefined;
    if (shared) {
      const index = shared.index(target, evaluate);
      capture?.set(target, structuredClone(shared.mesh(target, evaluate)));
      this.indices.set(target, index);
      return index;
    }
    // A one-shot compilation can release the mesh after indexing or
    // transfer it directly to the result when capture was requested.
    const buffers = buildTarget(target, evaluate(), this.geometry);
    const index = createSurfaceIndex(buffers);
    this.indices.set(target, index);
    capture?.set(target, buffers);
    return index;
  }
}

function alignToNormal(frame: MutableFrame, normal: Vec3): void {
  // Express the hit in the site's own axes so the shortest tilt preserves
  // the authored heading. The composed orientation is already unit length.
  const [x, y, z, w] = frame.orientation;
  const [nx, ny, nz] = rotateVector([-x, -y, -z, w], normal);
  const horizontal = Math.hypot(nx, nz);
  if (horizontal <= ORIENTATION_EPSILON) {
    // At opposite up, turn around local forward to resolve the ambiguous axis.
    if (ny < 0) applyRotation(frame, [0, 0, 1, 0]);
    return;
  }
  // +Y cross n = (nz, 0, -nx). atan2 stays stable near a half-turn.
  const half = Math.atan2(horizontal, ny) / 2;
  const factor = Math.sin(half) / horizontal;
  applyRotation(frame, [nz * factor, 0, -nx * factor, Math.cos(half)]);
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
    if (projection.alignNormal) alignToNormal(frame, hit.geometricNormal);
    // Dynamic sites are already sampled. Replaying the input program would
    // restore the unprojected origin when the caller inspects an anchor.
    if (frame.program) frame.program = undefined;
    return true;
  } catch (error) {
    if (error instanceof ModelerError) fail(error.code, error.message, target);
    throw error;
  }
}
