import type { AcceptedEnvironmentMap } from '../environment/index.js';

export const PREFILTER_WIDTH = 64;
export const PREFILTER_HEIGHT = 32;
export const PREFILTER_LEVELS = 6;
const PI = Math.PI;
type Vector = readonly number[];
const dot = (a: Vector, b: Vector) =>
  (a[0] ?? 0) * (b[0] ?? 0) + (a[1] ?? 0) * (b[1] ?? 0) + (a[2] ?? 0) * (b[2] ?? 0);
function cross(a: Vector, b: Vector): number[] {
  return [
    (a[1] ?? 0) * (b[2] ?? 0) - (a[2] ?? 0) * (b[1] ?? 0),
    (a[2] ?? 0) * (b[0] ?? 0) - (a[0] ?? 0) * (b[2] ?? 0),
    (a[0] ?? 0) * (b[1] ?? 0) - (a[1] ?? 0) * (b[0] ?? 0),
  ];
}
function normalize(v: Vector): number[] {
  const length = Math.hypot(...v);
  return length > 0 ? v.map((c) => c / length) : [0, 1, 0];
}
function direction(x: number, y: number, width: number, height: number): number[] {
  const phi = ((x + 0.5) / width - 0.5) * 2 * PI;
  const theta = ((y + 0.5) / height) * PI;
  return [Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi)];
}
function basis(v: Vector): number[] {
  const [x = 0, y = 0, z = 0] = v;
  return [
    Math.sqrt(1 / (4 * PI)),
    Math.sqrt(3 / (4 * PI)) * y,
    Math.sqrt(3 / (4 * PI)) * z,
    Math.sqrt(3 / (4 * PI)) * x,
    Math.sqrt(15 / (4 * PI)) * x * y,
    Math.sqrt(15 / (4 * PI)) * y * z,
    Math.sqrt(5 / (16 * PI)) * (3 * z * z - 1),
    Math.sqrt(15 / (4 * PI)) * x * z,
    Math.sqrt(15 / (16 * PI)) * (x * x - y * y),
  ];
}

/** Same unrotated texel-centred seam/pole conventions as SPEC-0620. */
export function sampleEnvironment(map: AcceptedEnvironmentMap, v: Vector): number[] {
  const longitude = v[0] === 0 && v[2] === 0 ? 0 : Math.atan2(v[2] ?? 0, v[0] ?? 0);
  const u = longitude / (2 * PI) + 0.5;
  const pointX = (u - Math.floor(u)) * map.width - 0.5;
  const pointY = (Math.acos(Math.max(-1, Math.min(1, v[1] ?? 0))) / PI) * map.height - 0.5;
  const lowerX = Math.floor(pointX);
  const lowerY = Math.floor(pointY);
  const fx = pointX - lowerX;
  const fy = pointY - lowerY;
  const rgb = [0, 0, 0];
  for (let dy = 0; dy < 2; dy++) {
    const y = Math.max(0, Math.min(map.height - 1, lowerY + dy));
    for (let dx = 0; dx < 2; dx++) {
      const x = (((lowerX + dx) % map.width) + map.width) % map.width;
      const weight = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy);
      for (let c = 0; c < 3; c++)
        rgb[c] = (rgb[c] ?? 0) + (map.pixels[(y * map.width + x) * 3 + c] ?? 0) * weight;
    }
  }
  return rgb;
}

export function evaluateDiffuseSH(sh: Float32Array, normal: Vector): number[] {
  const values = basis(normal);
  return [0, 1, 2].map((c) =>
    Math.max(
      0,
      values.reduce((sum, value, i) => sum + value * (sh[i * 4 + c] ?? 0), 0),
    ),
  );
}

export interface RasterEnvironment {
  readonly raw: Float32Array<ArrayBuffer>;
  readonly sh: Float32Array<ArrayBuffer>;
  readonly prefilter: Float32Array<ArrayBuffer>;
}

/** Bounded deterministic CPU preparation, performed once per mapped backend. */
export function prepareRasterEnvironment(map: AcceptedEnvironmentMap): RasterEnvironment {
  const raw = new Float32Array(map.width * map.height * 4);
  const mean = [0, 0, 0];
  let total = 0;
  let constant = true;
  for (let y = 0; y < map.height; y++) {
    const weight = Math.sin(((y + 0.5) / map.height) * PI);
    for (let x = 0; x < map.width; x++) {
      total += weight;
      for (let c = 0; c < 3; c++) {
        const value = map.pixels[(y * map.width + x) * 3 + c] ?? 0;
        raw[(y * map.width + x) * 4 + c] = value;
        mean[c] = (mean[c] ?? 0) + value * weight;
        if (value !== map.pixels[c]) constant = false;
      }
    }
  }
  for (let c = 0; c < 3; c++) mean[c] = constant ? (map.pixels[c] ?? 0) : (mean[c] ?? 0) / total;
  const coefficients = new Float64Array(36);
  for (let c = 0; c < 3; c++) coefficients[c] = (mean[c] ?? 0) / Math.sqrt(1 / (4 * PI));
  if (!constant)
    for (let y = 0; y < map.height; y++) {
      const weight = (Math.sin(((y + 0.5) / map.height) * PI) * 4 * PI) / total;
      for (let x = 0; x < map.width; x++) {
        const values = basis(direction(x, y, map.width, map.height));
        for (let i = 1; i < 9; i++)
          for (let c = 0; c < 3; c++) {
            const band = i < 4 ? 2 / 3 : 1 / 4;
            const index = i * 4 + c;
            coefficients[index] =
              (coefficients[index] ?? 0) +
              ((map.pixels[(y * map.width + x) * 3 + c] ?? 0) - (mean[c] ?? 0)) *
                (values[i] ?? 0) *
                weight *
                band;
          }
      }
    }
  const prefilter = new Float32Array(PREFILTER_WIDTH * PREFILTER_HEIGHT * PREFILTER_LEVELS * 4);
  for (let level = 0; level < PREFILTER_LEVELS; level++) {
    const alpha = Math.max(0.001, ((level + 1) / PREFILTER_LEVELS) ** 2);
    for (let y = 0; y < PREFILTER_HEIGHT; y++)
      for (let x = 0; x < PREFILTER_WIDTH; x++) {
        const rgb = [0, 0, 0];
        let weights = 0;
        if (constant) {
          rgb.splice(0, 3, ...mean);
          weights = 1;
        } else {
          const n = direction(x, y, PREFILTER_WIDTH, PREFILTER_HEIGHT);
          const tangent = normalize(cross(Math.abs(n[1] ?? 0) > 0.9 ? [1, 0, 0] : [0, 1, 0], n));
          const bitangent = cross(n, tangent);
          for (let i = 0; i < 64; i++) {
            let bits = i;
            let inverse = 0;
            let place = 0.5;
            while (bits) {
              inverse += (bits & 1) * place;
              bits >>>= 1;
              place *= 0.5;
            }
            const phi = (2 * PI * i) / 64;
            const cosine = Math.sqrt((1 - inverse) / (1 + (alpha * alpha - 1) * inverse));
            const sine = Math.sqrt(Math.max(0, 1 - cosine * cosine));
            const h = normalize(
              [0, 1, 2].map(
                (axis) =>
                  (tangent[axis] ?? 0) * Math.cos(phi) * sine +
                  (bitangent[axis] ?? 0) * Math.sin(phi) * sine +
                  (n[axis] ?? 0) * cosine,
              ),
            );
            const nh = dot(n, h);
            const l = normalize(h.map((v, axis) => 2 * nh * v - (n[axis] ?? 0)));
            const weight = Math.max(0, dot(n, l));
            if (weight === 0) continue;
            const sample = sampleEnvironment(map, l);
            for (let c = 0; c < 3; c++) rgb[c] = (rgb[c] ?? 0) + (sample[c] ?? 0) * weight;
            weights += weight;
          }
        }
        const offset = ((level * PREFILTER_HEIGHT + y) * PREFILTER_WIDTH + x) * 4;
        for (let c = 0; c < 3; c++) prefilter[offset + c] = (rgb[c] ?? 0) / weights;
      }
  }
  return { raw, sh: Float32Array.from(coefficients), prefilter };
}
