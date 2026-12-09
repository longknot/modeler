import { planarMirrors } from './planar-mirrors.js';
export const GUIDED_ESTIMATORS = ['additive', 'replacement', 'connections'] as const;
export type GuidedEstimator = (typeof GUIDED_ESTIMATORS)[number];
export function validateGuidedEstimator(value: unknown) {
  if (!GUIDED_ESTIMATORS.includes(value as GuidedEstimator))
    throw Error('Unknown mirror lighting strategy');
}
/** Trace-only metadata occupies unused direction .w lanes, preserving .xyz and ABI. */
export function installReplacementPlanes(packed: Float32Array, config: Uint32Array<ArrayBuffer>) {
  let count = 0;
  for (let t = 0; t < packed.length / 36; t++) if (packed[t * 36 + 7] === 1) count++;
  let planes: ReturnType<typeof planarMirrors> = [];
  if (count <= 64)
    try {
      planes = planarMirrors(packed).slice(0, 8);
    } catch (error) {
      if (!(error instanceof Error) || !error.message.includes('at most32')) throw error;
    }
  const values = new Float32Array(config.buffer, config.byteOffset, config.length);
  planes.forEach((p, i) =>
    [...p.p, p.first, ...p.n, p.last].forEach((v, j) => {
      values[12 + (i * 8 + j) * 4 + 3] = v;
    }),
  );
  values[523] = planes.length;
  return planes.length;
}

export function installSpecularTargets(packed: Float32Array, config: Uint32Array<ArrayBuffer>) {
  let count = installReplacementPlanes(packed, config);
  const values = new Float32Array(config.buffer, config.byteOffset, config.length);
  for (let t = 0; t < packed.length / 36 && count < 8; t++)
    if (packed[t * 36 + 7] === 3) {
      const at = t * 36;
      [
        packed[at] ?? 0,
        packed[at + 1] ?? 0,
        packed[at + 2] ?? 0,
        -1,
        packed[at + 3] ?? 0,
        0,
        0,
        t,
      ].forEach((v, j) => {
        values[12 + (count * 8 + j) * 4 + 3] = v;
      });
      count++;
    }
  values[523] = count;
  return count;
}
