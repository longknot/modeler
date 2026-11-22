import tendrils from '../../../webapp/public/samples/tendrils.mdg?raw';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import probeScene from './probe-scene.mdg?raw';
import boxes from './scene.mdg?raw';

export interface ScenePreset {
  readonly label: string;
  readonly source: string;
  readonly studio: boolean;
  readonly mirrors?: boolean;
  readonly cameraOrbit?: readonly [number, number];
}

export const SCENES = {
  'probe-mirrors': {
    label: 'Probe test · floor + mirrors',
    source: probeScene,
    studio: false,
    mirrors: true,
  },
  boxes: { label: 'Boxes', source: boxes, studio: false },
  mirrors: { label: 'Mirrors · colored boxes', source: boxes, studio: false, mirrors: true },
  'tendrils-preview': {
    label: 'Tendrils · preview',
    // A later minsize directive is an existing DSL override, not a source preprocessor.
    source: `${tendrils}\nminsize 0.3\n`,
    studio: true,
  },
  tendrils: { label: 'Tendrils · full detail', source: tendrils, studio: true },
  'tendrils-mirrors': {
    label: 'Tendrils · full detail + mirrors',
    source: tendrils,
    studio: true,
    mirrors: true,
    cameraOrbit: [0.08, 0.045],
  },
} as const satisfies Readonly<Record<string, ScenePreset>>;
export type SceneName = keyof typeof SCENES;

export interface StudioGeometry {
  readonly buffers: GeometryBuffers;
  readonly scale: number;
  readonly offset: readonly [number, number, number];
  readonly wall?: number;
}

/** Keep the original DSL untouched; append static studio triangles to its normalized mesh. */
export function prepareStudio(buffers: GeometryBuffers, studio: boolean): StudioGeometry {
  if (!studio) return { buffers, scale: 1, offset: [0, 0, 0] };
  const lower = [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY];
  const upper = [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (let vertex = 0; vertex < buffers.positions.length; vertex += 4) {
    for (let axis = 0; axis < 3; axis++) {
      lower[axis] = Math.min(lower[axis] as number, buffers.positions[vertex + axis] as number);
      upper[axis] = Math.max(upper[axis] as number, buffers.positions[vertex + axis] as number);
    }
  }
  const extent = upper.map((value, i) => value - (lower[i] as number));
  const scale = 4 / Math.max(...extent);
  const offset: [number, number, number] = [
    -((lower[0] as number) + (upper[0] as number)) * 0.5 * scale,
    -(lower[1] as number) * scale,
    -((lower[2] as number) + (upper[2] as number)) * 0.5 * scale,
  ];
  const vertexCount = buffers.positions.length / 4;
  const positions = new Float32Array((vertexCount + 12) * 4);
  const normals = new Float32Array((vertexCount + 12) * 3);
  const colors = new Float32Array((vertexCount + 12) * 4);
  const weights = new Float32Array((vertexCount + 12) * 4);
  const bones = new Uint16Array(vertexCount + 12);
  positions.set(buffers.positions);
  normals.set(buffers.normals);
  colors.set(buffers.colors);
  weights.set(buffers.weights);
  bones.set(buffers.bones);
  for (let vertex = 0; vertex < vertexCount; vertex++)
    for (let axis = 0; axis < 3; axis++)
      positions[vertex * 4 + axis] =
        (positions[vertex * 4 + axis] as number) * scale + (offset[axis] as number);
  const floor = -0.015;
  const wall = (upper[2] as number) * scale + offset[2] + 0.65;
  const room = [
    [-5, floor, -5],
    [5, floor, 5],
    [5, floor, -5],
    [-5, floor, -5],
    [-5, floor, 5],
    [5, floor, 5],
    [-5, floor, wall],
    [5, 6, wall],
    [5, floor, wall],
    [-5, floor, wall],
    [-5, 6, wall],
    [5, 6, wall],
  ];
  for (let i = 0; i < room.length; i++) {
    positions.set([...(room[i] as number[]), 1], (vertexCount + i) * 4);
    normals.set(i < 6 ? [0, 1, 0] : [0, 0, -1], (vertexCount + i) * 3);
    colors.set(i < 6 ? [0.65, 0.65, 0.65, 0] : [0.55, 0.55, 0.55, 0], (vertexCount + i) * 4);
  }
  return { buffers: { positions, normals, colors, weights, bones }, scale, offset, wall };
}
