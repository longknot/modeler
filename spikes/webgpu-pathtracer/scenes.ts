import tendrils from '../../../modeler-playground/public/samples/tendrils.mdg?raw';
import type { GeometryBuffers } from '../../src/geometry/types.js';
import balls from './ball-scene.mdg?raw';
import probeScene from './probe-scene.mdg?raw';
import boxes from './scene.mdg?raw';

export interface ScenePreset {
  readonly label: string;
  readonly source: string;
  readonly studio: boolean;
  readonly mirrors?: boolean;
  readonly mirrorTendrils?: boolean;
  readonly mirrorBalls?: boolean;
  readonly studioMirrorBall?: boolean;
  readonly nativeBalls?: boolean;
  readonly cameraOrbit?: readonly [number, number];
}

function mirrorCrowd(count: 8 | 64): string {
  const side = count === 8 ? 4 : 8;
  const rows = count / side;
  const radius = count === 8 ? 0.4 : 0.22;
  const spacing = count === 8 ? 1.15 : 0.57;
  const shapes = Array.from(
    { length: count },
    (_, i) =>
      `BALL { x ${((i % side) - (side - 1) / 2) * spacing} y ${radius} z ${(Math.floor(i / side) - (rows - 1) / 2) * spacing + 0.35} s ${radius} R 0.95 G 0.95 B 0.95 }`,
  ).join('\n');
  return `${balls}\nstartshape BALL_CROWD\nrule BALL_CROWD { FACE { s 3.5 rx -90 R 0.72 G 0.72 B 0.72 } BACK { R 0.65 G 0.65 B 0.65 } ${shapes} }`;
}

export const SCENES = {
  'balls-8': {
    label: 'BALL · 8 mirror spheres',
    source: mirrorCrowd(8),
    studio: false,
    mirrorBalls: true,
    nativeBalls: true,
  },
  'balls-64': {
    label: 'BALL · 64 mirror spheres',
    source: mirrorCrowd(64),
    studio: false,
    mirrorBalls: true,
    nativeBalls: true,
  },
  'ball-mirrors': {
    label: 'BALL · analytic mirror sphere',
    nativeBalls: true,
    source: balls,
    studio: false,
    mirrorBalls: true,
  },
  balls: { label: 'BALL · diffuse sphere', source: balls, studio: false, nativeBalls: true },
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
  'tendrils-reflective-preview': {
    label: 'Reflective tendrils · preview + planar mirrors',
    source: `${tendrils}\nminsize 0.3\n`,
    studio: true,
    mirrors: true,
    mirrorTendrils: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-reflective': {
    label: 'Reflective tendrils · full detail + planar mirrors',
    source: tendrils,
    studio: true,
    mirrors: true,
    mirrorTendrils: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-mixed-preview': {
    label: 'Tendrils · preview + planar & spherical mirrors',
    source: `${tendrils}\nminsize 0.3\n`,
    studio: true,
    studioMirrorBall: true,
    mirrorBalls: true,
    nativeBalls: true,
    mirrors: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-mixed': {
    label: 'Tendrils · full detail + planar & spherical mirrors',
    source: tendrils,
    studio: true,
    studioMirrorBall: true,
    mirrorBalls: true,
    nativeBalls: true,
    mirrors: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-ball-preview': {
    label: 'Tendrils · preview + spherical mirror',
    source: `${tendrils}\nminsize 0.3\n`,
    studio: true,
    studioMirrorBall: true,
    mirrorBalls: true,
    nativeBalls: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-ball': {
    label: 'Tendrils · full detail + spherical mirror',
    source: tendrils,
    studio: true,
    studioMirrorBall: true,
    mirrorBalls: true,
    nativeBalls: true,
    cameraOrbit: [0.08, 0.045],
  },
  'tendrils-mirrors-preview': {
    label: 'Tendrils · preview + mirrors',
    source: `${tendrils}\nminsize 0.3\n`,
    studio: true,
    mirrors: true,
    cameraOrbit: [0.08, 0.045],
  },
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
export function prepareStudio(
  buffers: GeometryBuffers,
  studio: boolean,
  sideCards = false,
): StudioGeometry {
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
  const roomVertices = sideCards ? 24 : 12;
  const positions = new Float32Array((vertexCount + roomVertices) * 4);
  const normals = new Float32Array((vertexCount + roomVertices) * 3);
  const colors = new Float32Array((vertexCount + roomVertices) * 4);
  const weights = new Float32Array((vertexCount + roomVertices) * 4);
  const bones = new Uint16Array(vertexCount + roomVertices);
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
  if (sideCards) {
    for (const x of [-3.8, 3.8])
      room.push(
        [x, floor, -3],
        [x, 5, wall],
        [x, floor, wall],
        [x, floor, -3],
        [x, 5, -3],
        [x, 5, wall],
      );
  }
  for (let i = 0; i < room.length; i++) {
    positions.set([...(room[i] as number[]), 1], (vertexCount + i) * 4);
    normals.set(
      i < 6 ? [0, 1, 0] : i < 12 ? [0, 0, -1] : i < 18 ? [1, 0, 0] : [-1, 0, 0],
      (vertexCount + i) * 3,
    );
    colors.set(
      i < 6
        ? [0.65, 0.65, 0.65, 0]
        : i < 12
          ? [0.55, 0.55, 0.55, 0]
          : i < 18
            ? [0.8, 0.77, 0.7, 0]
            : [0.7, 0.76, 0.8, 0],
      (vertexCount + i) * 4,
    );
  }
  const primitives = buffers.primitives?.map((ball) => ({
    ...ball,
    center: ball.center.map((v, axis) => v * scale + (offset[axis] as number)) as [
      number,
      number,
      number,
    ],
    radius: ball.radius * scale,
  }));
  return {
    buffers: { positions, normals, colors, weights, bones, ...(primitives ? { primitives } : {}) },
    scale,
    offset,
    wall,
  };
}
