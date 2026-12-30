import { lookAt, multiplyMat4, perspective } from '../../src/camera/index.ts';
import { createModeler } from '../../src/index.ts';
import { LEGACY_MATERIAL_ID, resolveMaterial } from '../../src/materials/index.ts';
import { packedBones } from '../../src/render/bones.ts';
import { plainVisibility } from '../../src/render/frustum.ts';
import { ground, heights, ox, oz, roads, side, step, unit } from '../vehicle-motion/physics.mjs';

// Freeze the renderer inputs before timing so all layouts see the same visible work.
function workload(name, g, frames, cull) {
  const visible = plainVisibility(g, cull);
  const poses = frames.map((frame) => {
    const state = new Float32Array(56);
    state.set(frame.viewProjection);
    state.set(frame.cameraPosition, 16);
    frame.lights?.forEach((light, i) => {
      state.set(light.position, 20 + i * 4);
      state.set(light.color, 36 + i * 4);
    });
    state[52] = frame.lights?.length ?? 0;
    state[55] = frame.time ?? 0;
    const ranges = visible(frame.viewProjection, frame.bones);
    return { state, bones: packedBones(frame.bones), ranges };
  });
  return { name, g, poses };
}

export function foundry({ source, width, height }) {
  let g;
  let frame;
  const view = createModeler({
    backend: {
      upload(next) {
        if (g && g !== next) throw Error('Foundry geometry changed');
        g = next;
      },
      render(next) {
        frame = next;
      },
      getCapabilities: () => ({
        contractVersion: 1,
        technology: 'webgpu',
        mode: 'raster',
        maxBones: 65536,
        supportedFeatures: [],
        enabledFeatures: [],
        supportedMaterialModels: ['surface-v1'],
      }),
      capturePixels() {},
      resize() {},
      isAvailable: () => true,
      dispose() {},
    },
  });
  view.resize(width, height);
  const result = view.compile(source);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  view.setFov(62);
  const poses = [
    [0, -13.15, 0, 0],
    [1, -11.8, 12, -4],
    [-8, -7, 65, 6],
    [3, 4, -140, 12],
    [0, 11, 180, -6],
    [10, 1, -80, 2],
  ];
  const frames = poses.map(([x, z, Heading, Pitch], i) => {
    view.setLiveParams({ X: x * 0.27, Z: z * 0.27, Heading, Pitch, Yaw0: i * 30, DX0: i * 0.1 });
    return structuredClone(frame);
  });
  if (!g.materialIds || frames[0].bones.length < 2)
    throw Error('Expected rigged arena with materials');
  const scene = workload('Foundry', g, frames, true);
  view.dispose();
  return scene;
}

export function terrain({ width, height }) {
  const count = 6 * (side - 1) ** 2;
  const positions = new Float32Array(count * 4);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const materialIds = new Uint32Array(count / 3);
  const materials = [
    [0.67, 0.22, 0.08],
    [0.92, 0.46, 0.16],
    [0.32, 0.16, 0.13],
  ].map((baseColor) => resolveMaterial({ baseColor, glossiness: 0.21 }, [1, 1, 1, 0]));
  let v = 0;
  for (let j = 0; j < side - 1; j++) {
    for (let i = 0; i < side - 1; i++) {
      const a = j * side + i;
      const slot = roads[a] < 6 ? 1 : heights[a] > 4 ? 2 : 0;
      materialIds.fill(a % 97 === 0 ? LEGACY_MATERIAL_ID : slot, v / 3, v / 3 + 2);
      for (const k of [a, a + side, a + 1, a + side + 1, a + 1, a + side]) {
        const x = ox + (k % side) * step;
        const z = oz + Math.floor(k / side) * step;
        positions.set([x, heights[k], z, 1], 4 * v);
        normals.set(
          unit([
            ground(x - step, z) - ground(x + step, z),
            2 * step,
            ground(x, z - step) - ground(x, z + step),
          ]),
          3 * v,
        );
        colors.set([0.72, 0.28, 0.09, 0], 4 * v++);
      }
    }
  }
  const g = {
    positions,
    normals,
    colors,
    weights: new Float32Array(count * 4),
    bones: new Uint16Array(count),
    materialIds,
    materials,
  };
  const frames = [
    [70, 240, 290],
    [5, 26, 95],
    [183, 54, -140],
  ].map((cameraPosition) => ({
    cameraPosition,
    viewProjection: multiplyMat4(
      perspective(Math.PI / 3, width / height, 0.1, 1000),
      lookAt(cameraPosition, [60, 0, 0], [0, 1, 0]),
    ),
    bones: [Float32Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)],
    lights: [{ position: [45, 130, -63], color: [1, 0.9, 0.8] }],
  }));
  return workload('Dustline grid', g, frames, true);
}
