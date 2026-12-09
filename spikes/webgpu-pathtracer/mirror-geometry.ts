import type { GeometryBuffers } from '../../src/geometry/types.js';

// Explicit spike fixture assignment. Source alpha/weights/normals retain their meanings.
export function appendMirrorPanels(input: GeometryBuffers, studioWall?: number) {
  const firstMirror = input.positions.length / 12;
  const start = firstMirror * 3;
  const positions = new Float32Array(input.positions.length + 12 * 4);
  const normals = new Float32Array(input.normals.length + 12 * 3);
  const colors = new Float32Array(input.colors.length + 12 * 4);
  const weights = new Float32Array(input.weights.length + 12 * 4);
  const bones = new Uint16Array(input.bones.length + 12);
  positions.set(input.positions);
  normals.set(input.normals);
  colors.set(input.colors);
  weights.set(input.weights);
  bones.set(input.bones);
  const panels =
    studioWall === undefined
      ? [
          [-2.4, 0.015, -1.9],
          [2.4, 0.015, 2],
          [2.4, 0.015, -1.9],
          [-2.4, 0.015, -1.9],
          [-2.4, 0.015, 2],
          [2.4, 0.015, 2],
          [-3.2, 0.1, -2.48],
          [3.2, 0.1, -2.48],
          [3.2, 3.7, -2.48],
          [-3.2, 0.1, -2.48],
          [3.2, 3.7, -2.48],
          [-3.2, 3.7, -2.48],
        ]
      : [
          [-3, -0.005, -3],
          [3, -0.005, studioWall - 0.05],
          [3, -0.005, -3],
          [-3, -0.005, -3],
          [-3, -0.005, studioWall - 0.05],
          [3, -0.005, studioWall - 0.05],
          [-3.2, 0.05, studioWall - 0.015],
          [3.2, 4.8, studioWall - 0.015],
          [3.2, 0.05, studioWall - 0.015],
          [-3.2, 0.05, studioWall - 0.015],
          [-3.2, 4.8, studioWall - 0.015],
          [3.2, 4.8, studioWall - 0.015],
        ];
  for (const [i, position] of panels.entries()) {
    positions.set([...position, 1], (start + i) * 4);
    normals.set(i < 6 ? [0, 1, 0] : [0, 0, studioWall === undefined ? 1 : -1], (start + i) * 3);
    colors.set([0.95, 0.95, 0.95, 0], (start + i) * 4);
  }
  return {
    buffers: {
      positions,
      normals,
      colors,
      weights,
      bones,
      ...(input.primitives ? { primitives: input.primitives } : {}),
    },
    firstMirror,
  };
}

// Three vec4s per vertex. normal.w is private GPU padding, not a source attribute.
export function packTriangles(buffers: GeometryBuffers, firstMirror = Number.POSITIVE_INFINITY) {
  const vertices = buffers.positions.length / 4;
  const packed = new Float32Array(vertices * 12);
  for (let vertex = 0; vertex < vertices; vertex++) {
    packed.set(buffers.positions.subarray(vertex * 4, vertex * 4 + 4), vertex * 12);
    packed.set(buffers.normals.subarray(vertex * 3, vertex * 3 + 3), vertex * 12 + 4);
    packed[vertex * 12 + 7] = Number(vertex >= firstMirror * 3);
    packed.set(buffers.colors.subarray(vertex * 4, vertex * 4 + 4), vertex * 12 + 8);
  }
  return packed;
}
