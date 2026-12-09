import { buildGeometry } from '../../src/geometry/index.js';
import type { GeometryBuffers } from '../../src/geometry/types.js';
/** Append after studio normalization so adding a mirror does not shrink the tendrils. */
export function appendStudioMirrorBall(input: GeometryBuffers): GeometryBuffers {
  const built = buildGeometry({
    irVersion: 1,
    commands: [
      {
        kind: 'ball',
        frame: {
          position: [1.65, 0.85, 0.8],
          orientation: [0, 0, 0, 1],
          scale: 0.85,
          color: [0.95, 0.95, 0.95, 0],
          weight: [0, 0, 0, 0],
          bone: 0,
        },
      },
    ],
  });
  if (!built.ok) throw Error(JSON.stringify(built.diagnostics));
  const ball = built.buffers;
  const append = (a: Float32Array, b: Float32Array) => {
    const result = new Float32Array(a.length + b.length);
    result.set(a);
    result.set(b, a.length);
    return result;
  };
  const bones = new Uint16Array(input.bones.length + ball.bones.length);
  bones.set(input.bones);
  bones.set(ball.bones, input.bones.length);
  return {
    positions: append(input.positions, ball.positions),
    normals: append(input.normals, ball.normals),
    colors: append(input.colors, ball.colors),
    weights: append(input.weights, ball.weights),
    bones,
    primitives: [
      ...(input.primitives ?? []),
      ...(ball.primitives ?? []).map((p) => ({
        ...p,
        firstTriangle: p.firstTriangle + input.positions.length / 12,
      })),
    ],
  };
}
