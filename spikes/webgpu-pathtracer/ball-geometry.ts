import { snapshotPrimitives } from '../../src/geometry/primitives.js';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import { packTriangles } from './mirror-geometry.js';

/** Private trace ABI: one ball occupies one triangle slot, tagged in normal.w.
 * The BVH gets a bounds proxy only; the shader never intersects that proxy. */
export function packRayScene(
  buffers: GeometryBuffers,
  firstMirror = Number.POSITIVE_INFINITY,
  mirrorBalls = false,
) {
  const primitives = snapshotPrimitives(buffers.primitives, buffers.positions.length / 12) ?? [];
  if (primitives.some((p) => p.bone !== 0)) throw Error('Native BALL requires static bone zero');
  const original = packTriangles(buffers, firstMirror);
  const sourceTriangles = buffers.positions.length / 12;
  if (!primitives.length)
    return {
      packed: original,
      positions: buffers.positions,
      balls: 0,
      meshTriangles: sourceTriangles,
    };
  const removed = primitives.reduce((sum, p) => sum + p.triangleCount, 0);
  const meshTriangles = sourceTriangles - removed;
  const count = meshTriangles + primitives.length;
  const packed = new Float32Array(count * 36);
  const positions = new Float32Array(count * 12);
  let target = 0;
  let primitiveIndex = 0;
  for (let source = 0; source < sourceTriangles; ) {
    const ball = primitives[primitiveIndex];
    if (ball && source === ball.firstTriangle) {
      packed.set([...ball.center, ball.radius], target * 36);
      packed[target * 36 + 7] = mirrorBalls ? 3 : 2;
      packed.set(ball.color, target * 36 + 8);
      positions.set(
        [
          ...ball.center.map((v) => v - ball.radius),
          1,
          ...ball.center.map((v) => v + ball.radius),
          1,
          ...ball.center,
          1,
        ],
        target * 12,
      );
      source += ball.triangleCount;
      primitiveIndex++;
    } else {
      packed.set(original.subarray(source * 36, (source + 1) * 36), target * 36);
      positions.set(buffers.positions.subarray(source * 12, (source + 1) * 12), target * 12);
      source++;
    }
    target++;
  }
  return { packed, positions, balls: primitives.length, meshTriangles };
}
