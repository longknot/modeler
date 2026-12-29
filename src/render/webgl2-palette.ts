import type { GeometryBuffers } from '../geometry/index.js';
import type { TextureRun } from './texture-images.js';

export const PALETTE_SIZE = 16;
const MIN_RUNS = 64;

export function packPalette(g: GeometryBuffers, runCount: number) {
  const { materialIds, materials, bones } = g;
  if (runCount < MIN_RUNS || !materialIds || !materials) return;
  const slots = new Map<number, number>();
  const table = new Float32Array(PALETTE_SIZE * 12);
  // Do not assume one ID per run. Distinct IDs can resolve to equal surfaces.
  for (const id of materialIds) {
    if (slots.has(id)) continue;
    const m = materials[id];
    if (!m || m.texture || slots.size === PALETTE_SIZE) return;
    table.set(
      [
        ...m.baseColor,
        0,
        ...m.emission,
        m.metallicity,
        m.glossiness,
        m.transmission,
        m.ior,
        m.reflectivity,
      ],
      slots.size * 12,
    );
    slots.set(id, slots.size);
  }
  if (slots.size < 2) return;
  const pairs = new Uint16Array(bones.length * 2);
  let vertex = 0;
  for (const id of materialIds) {
    const slot = slots.get(id) as number;
    for (let j = 0; j < 3; j++, vertex++) {
      pairs[vertex * 2] = bones[vertex] as number;
      pairs[vertex * 2 + 1] = slot;
    }
  }
  return { table, pairs };
}

/** One part and one camera pass. Keep visibility decisions and primitive order. */
export function drawPalette(gl: WebGL2RenderingContext, runs: readonly TextureRun[]) {
  let start = 0;
  let end = 0;
  for (const { first, count } of runs) {
    if (first !== end) {
      if (end > start) gl.drawArrays(gl.TRIANGLES, start, end - start);
      start = first;
    }
    end = first + count;
  }
  if (end > start) gl.drawArrays(gl.TRIANGLES, start, end - start);
}
