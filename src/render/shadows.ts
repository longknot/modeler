import type { GeometryBuffers } from '../geometry/index.js';
import { RenderError, type RenderFrame, type ShadowOptions } from './types.js';

export type ShadowProfile = Required<Omit<ShadowOptions, 'bounds'>> & Pick<ShadowOptions, 'bounds'>;
type Mesh = Pick<GeometryBuffers, 'positions' | 'bones'>;
const finite = (n: unknown): n is number =>
  typeof n === 'number' && Number.isFinite(Math.fround(n));
export function shadowOptions(
  value?: ShadowOptions | false,
  custom = false,
): ShadowProfile | undefined {
  if (value === undefined || value === false) return;
  const bad = (): never => {
    throw new RenderError('RND-E008', 'Invalid raster shadow settings');
  };
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (k) =>
        !['mode', 'ground', 'casters', 'strength', 'softness', 'resolution', 'bounds'].includes(k),
    )
  )
    return bad();
  const {
    mode = 'contact',
    strength = 0.8,
    softness = 0.6,
    resolution = 512,
    casters = 'all',
    ground = 0,
    bounds,
  } = value;
  if (
    !['contact', 'pcss'].includes(mode) ||
    !['all', 'moving'].includes(casters) ||
    ![128, 256, 512, 1024].includes(resolution) ||
    !finite(ground) ||
    ![strength, softness].every((v) => finite(v) && v >= 0 && v <= 1) ||
    (bounds !== undefined &&
      (!Array.isArray(bounds) ||
        bounds.length !== 3 ||
        !Array.from(bounds).every(finite) ||
        Math.fround(bounds[2]) <= 0))
  )
    return bad();
  if (strength === 0) return;
  if (custom) throw new RenderError('RND-E006', 'Raster shadows require built-in shading');
  return {
    mode,
    strength,
    softness,
    resolution,
    ground,
    casters,
    ...(bounds ? { bounds: [bounds[0], bounds[1], bounds[2]] as const } : {}),
  };
}

type Axis = 0 | 1 | 2;
const axes = [0, 1, 2] as const;
type Vec = [number, number, number];
type Box = { low: Vec; high: Vec };
function empty(): Box {
  return {
    low: [Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY],
    high: [Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY, Number.NEGATIVE_INFINITY],
  };
}
function extend(box: Box, axis: Axis, value: number) {
  box.low[axis] = Math.min(box.low[axis], value);
  box.high[axis] = Math.max(box.high[axis], value);
}
// Accepted snapshots are immutable. Scan once per geometry, then transform
// the local boxes using interval arithmetic, without expanding retained meshes.
type Batch = { bone: number; box: Box; first: number; count: number };
export type ShadowDraw = { part: number; first: number; count: number };
const boxes = new WeakMap<Mesh, { bones: Map<number, Box>; batches: Batch[] }>();
const batchSize = 512 * 3;
function localBoxes(mesh: Mesh) {
  let result = boxes.get(mesh);
  if (result) return result;
  result = { bones: new Map(), batches: [] };
  let batch: Batch | undefined;
  const vertices = mesh.bones.length - (mesh.bones.length % 3);
  for (let i = 0; i < vertices; i++) {
    const id = mesh.bones[i] as number;
    let box = result.bones.get(id);
    if (!box) {
      box = empty();
      result.bones.set(id, box);
    }
    if (!batch || batch.count === batchSize) {
      batch = { bone: id, box: empty(), first: i, count: 0 };
      result.batches.push(batch);
    }
    batch.count++;
    if (batch.bone !== id) batch.bone = -1;
    for (const j of axes) {
      const value = mesh.positions[i * 4 + j] as number;
      extend(box, j, value);
      extend(batch.box, j, value);
    }
  }
  boxes.set(mesh, result);
  return result;
}
function transformBox(result: Box, box: Box, m: Float32Array, conservative = false) {
  for (const axis of axes) {
    let lo = m[12 + axis] as number;
    let hi = lo;
    let magnitude = Math.abs(lo);
    for (const i of axes) {
      const v = m[axis + 4 * i] as number;
      lo += v * (v < 0 ? box.high[i] : box.low[i]);
      hi += v * (v < 0 ? box.low[i] : box.high[i]);
      magnitude += Math.abs(v) * Math.max(Math.abs(box.low[i]), Math.abs(box.high[i]));
    }
    // Include float32 multiply/add rounding even when large terms cancel.
    const pad = conservative ? Math.max(1, magnitude) * 1e-6 : 0;
    extend(result, axis, lo - pad);
    extend(result, axis, hi + pad);
  }
}
function worldBox(meshes: readonly Mesh[], frame: RenderFrame, moving: boolean): Box {
  const result = empty();
  for (const mesh of meshes)
    for (const [id, box] of localBoxes(mesh).bones) {
      const m = frame.bones?.[id];
      if (!m || (moving && id === 0)) continue;
      transformBox(result, box, m);
    }
  if (result.low[0] === Number.POSITIVE_INFINITY) return { low: [0, 0, 0], high: [0, 0, 0] };
  return result;
}

// Keep a face when the farthest forward corner could reach both side
// planes. Adjacent surviving batches share one non-indexed draw call.
export function pcssDraws(meshes: readonly Mesh[], frame: RenderFrame) {
  const lights = frame.lights ?? [];
  const faces = Array.from({ length: 6 * lights.length }, (): ShadowDraw[] => []);
  const near: Vec = [0, 0, 0];
  meshes.forEach((mesh, part) => {
    for (const batch of localBoxes(mesh).batches) {
      const m = frame.bones?.[batch.bone];
      const box = empty();
      if (m) transformBox(box, batch.box, m, true);
      const bounded = m && box.low.every(Number.isFinite) && box.high.every(Number.isFinite);
      for (const [l, { position: p }] of lights.entries()) {
        const epsilon = 1e-6 * Math.max(1, Math.abs(p[0]), Math.abs(p[1]), Math.abs(p[2]));
        if (bounded)
          for (const j of axes) near[j] = Math.max(0, box.low[j] - p[j], p[j] - box.high[j]);
        for (const j of axes) {
          const limit =
            Math.max(near[((j + 1) % 3) as Axis], near[((j + 2) % 3) as Axis]) - epsilon;
          for (let side = 0; side < 2; side++) {
            if (bounded && (side ? p[j] - box.low[j] : box.high[j] - p[j]) < limit) continue;
            const list = faces[l * 6 + j * 2 + side] as ShadowDraw[];
            const last = list[list.length - 1];
            if (last && last.part === part && last.first + last.count === batch.first)
              last.count += batch.count;
            else list.push({ part, first: batch.first, count: batch.count });
          }
        }
      }
    }
  });
  return faces;
}

// Six vec4s shared by GLSL and WGSL. The first is either floor centre/width/Y
// or four independent light ranges. A distant fill must not consume the depth
// precision of a nearby key. Then height/strength/softness/filter and lights.
function settings(profile: ShadowProfile, meshes: readonly Mesh[], frame: RenderFrame) {
  const contact = profile.mode === 'contact';
  const { low, high } = worldBox(meshes, frame, contact && profile.casters === 'moving');
  const size = Math.max(1e-5, ...axes.map((i) => high[i] - low[i]));
  const h = contact ? Math.max(0, high[1] - profile.ground) : 0;
  const cx = (low[0] + high[0] - 0.18 * h) * 0.5;
  const cz = (low[2] + high[2] - 0.12 * h) * 0.5;
  const width = Math.max(size, h * 0.5) * 1.5;
  const data = new Float32Array(24);
  data.set(contact && profile.bounds ? profile.bounds : [cx, cz, width]);
  data.set(
    [
      profile.ground,
      Math.max(h, size),
      profile.strength,
      profile.softness,
      Number(profile.casters === 'moving'),
    ],
    3,
  );
  if (!contact)
    frame.lights?.forEach(({ position, radius }, i) => {
      data.set(position, 8 + i * 4);
      data[11 + i * 4] = radius ?? 0;
      const far = Math.hypot(
        ...axes.map((j) =>
          Math.max(Math.abs(position[j] - low[j]), Math.abs(position[j] - high[j])),
        ),
      );
      data[i] = Math.max(1e-5, far * 1.01);
    });
  if (!data.every(Number.isFinite))
    throw new RenderError('RND-E008', 'Shadow volume exceeds float32 range');
  return data;
}

export class ShadowCache {
  private last: { meshes: readonly Mesh[]; frame: RenderFrame } | undefined;
  constructor(readonly profile: ShadowProfile) {}
  invalidate() {
    this.last = undefined;
  }
  update(
    meshes: readonly Mesh[],
    frame: RenderFrame,
    draw: (settings: Float32Array<ArrayBuffer>, faces: ShadowDraw[][]) => void,
  ) {
    const prev = this.last;
    if (
      prev &&
      prev.meshes.length === meshes.length &&
      meshes.every((m, i) => m === prev.meshes[i]) &&
      frame.bones?.length === prev.frame.bones?.length &&
      (frame.bones ?? []).every((m, i) => m.every((x, j) => x === prev.frame.bones?.[i]?.[j])) &&
      (this.profile.mode === 'contact' ||
        (frame.lights?.length === prev.frame.lights?.length &&
          (frame.lights ?? []).every(
            (l, i) =>
              l.radius === prev.frame.lights?.[i]?.radius &&
              l.position.every((x, j) => x === prev.frame.lights?.[i]?.position[j]),
          )))
    )
      return;
    this.last = undefined;
    const data = settings(this.profile, meshes, frame);
    draw(
      data,
      this.profile.mode === 'pcss'
        ? pcssDraws(meshes, frame)
        : [meshes.map((mesh, part) => ({ part, first: 0, count: mesh.bones.length }))],
    );
    this.last = { meshes, frame };
  }
}

export type ShadowMode = ShadowProfile['mode'];
// Deterministic area-uniform disk. The first tap always tests the central ray.
export function disk(type: string) {
  return Array.from({ length: 24 }, (_, i) => {
    const angle = i * 2.39996323;
    const r = Math.sqrt(i / 24);
    return `${type}(${(r * Math.cos(angle)).toFixed(7)},${(r * Math.sin(angle)).toFixed(7)})`;
  });
}
export const BLUR_PASSES = 6;
