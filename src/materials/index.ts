import type { Vec3, Vec4 } from '../ir/types.js';

export interface TexturePatch {
  readonly texture?: string;
  readonly uvScale?: readonly [number, number];
  readonly uvOffset?: readonly [number, number];
  readonly textureWrap?: 'repeat' | 'clamp';
  readonly textureFilter?: 'nearest' | 'linear';
}
/** CPU-only height metadata. Geometry sampling requires an explicit heightMaps option. */
export interface Displacement {
  readonly image: string;
  readonly amplitude: number;
  readonly midpoint: number;
  readonly subdivision: number;
  readonly interpolation: 'linear' | 'spline';
}
export interface MaterialPatch extends TexturePatch {
  readonly displacement?: Partial<Displacement>;
  readonly baseColor?: Vec3;
  readonly glossiness?: number;
  readonly reflectivity?: number;
  readonly metallicity?: number;
  readonly transmission?: number;
  readonly ior?: number;
  readonly emission?: Vec3;
}
export interface SurfaceMaterial extends TexturePatch {
  readonly model: 'surface-v1';
  readonly displacement?: Displacement;
  readonly baseColor: Vec3;
  readonly glossiness: number;
  readonly reflectivity: number;
  readonly metallicity: number;
  readonly transmission: number;
  readonly ior: number;
  readonly emission: Vec3;
}
export const LEGACY_MATERIAL_ID = 0xffffffff;
export const DISPLACEMENT_PROPERTIES = {
  displacement: 0,
  amplitude: 1,
  midpoint: 1,
  subdivision: 1,
  interpolation: 0,
} as const;
export const MATERIAL_PROPERTIES = {
  ...DISPLACEMENT_PROPERTIES,
  texture: 0,
  uvscale: 2,
  uvoffset: 2,
  wrap: 0,
  filter: 0,
  basecolor: 3,
  glossiness: 1,
  reflectivity: 1,
  metallicity: 1,
  transmission: 1,
  ior: 1,
  emission: 3,
} as const;
export class MaterialError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MaterialError';
  }
}
function invalid(message: string): never {
  throw new MaterialError('MAT-E002', message);
}
function scalar(v: unknown, key: string): number {
  if (
    typeof v !== 'number' ||
    !Number.isFinite(Math.fround(v)) ||
    v < (key === 'ior' ? 1 : 0) ||
    (!['ior', 'emission'].includes(key) && v > 1)
  )
    invalid(`Invalid material ${key}`);
  return Object.is(v, -0) ? 0 : v;
}
function displacementPatch(value: unknown): Partial<Displacement> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    invalid('Invalid displacement patch');
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === 'image') {
      if (typeof v !== 'string' || v.length > 256) invalid('Invalid displacement image name');
    } else if (key === 'interpolation') {
      if (v !== 'linear' && v !== 'spline')
        invalid('Expected linear or spline displacement interpolation');
    } else if (key === 'amplitude') {
      if (typeof v !== 'number' || !Number.isFinite(Math.fround(v)))
        invalid('Invalid displacement amplitude');
    } else if (key === 'subdivision') {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 8)
        invalid('Expected 0 to 8 whole subdivision levels');
    } else if (key === 'midpoint') {
      scalar(v, key);
    } else invalid(`Unknown displacement property ${key}`);
    out[key] = Object.is(v, -0) ? 0 : v;
  }
  return out;
}

// Compose validated patches before resolving defaults. An empty image clears
// only the binding, so a later image can reuse inherited settings.
export function mergeMaterials(
  base: MaterialPatch | undefined,
  local: MaterialPatch,
): MaterialPatch {
  if (base?.displacement && local.displacement)
    return { ...base, ...local, displacement: { ...base.displacement, ...local.displacement } };
  return { ...base, ...local };
}

export function validateMaterialPatch(value: unknown): MaterialPatch {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    invalid('Material patch must be an object');
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    if (key === 'displacement') {
      out.displacement = displacementPatch(v);
      continue;
    }
    if (
      ![
        'texture',
        'uvScale',
        'uvOffset',
        'textureWrap',
        'textureFilter',
        'baseColor',
        'glossiness',
        'reflectivity',
        'metallicity',
        'transmission',
        'ior',
        'emission',
      ].includes(key)
    )
      invalid(`Unknown material property ${key}`);
    if (key === 'texture') {
      if (typeof v !== 'string' || v.length > 256) invalid('Invalid texture resource name');
      out[key] = v;
    } else if (key === 'textureWrap' || key === 'textureFilter') {
      if (
        !(key === 'textureWrap' ? ['repeat', 'clamp'] : ['nearest', 'linear']).includes(v as string)
      )
        invalid(`Invalid ${key}`);
      out[key] = v;
    } else if (key === 'uvScale' || key === 'uvOffset') {
      if (
        !Array.isArray(v) ||
        v.length !== 2 ||
        !v.every(
          (x) => typeof x === 'number' && Number.isFinite(Math.fround(x)) && Math.abs(x) <= 1e6,
        )
      )
        invalid(`Invalid ${key}`);
      out[key] = v.map((x) => (Object.is(x, -0) ? 0 : x));
    } else if (key === 'baseColor' || key === 'emission') {
      if (!Array.isArray(v) || v.length !== 3) invalid(`Material ${key} must be an RGB tuple`);
      out[key] = Array.from(v, (x) => scalar(x, key)) as unknown as Vec3;
    } else out[key] = scalar(v, key);
  }
  return out as MaterialPatch;
}
export function resolveMaterial(patch: MaterialPatch, color: Vec4): SurfaceMaterial {
  return resolveValidated(validateMaterialPatch(patch), color);
}
function resolveValidated(p: MaterialPatch, color: Vec4): SurfaceMaterial {
  const ior = p.ior ?? 1.5;
  const d = p.displacement;
  return {
    model: 'surface-v1',
    ...(d?.image
      ? {
          displacement: {
            image: d.image,
            amplitude: d.amplitude ?? 1,
            midpoint: d.midpoint ?? 0.5,
            subdivision: d.subdivision ?? 0,
            interpolation: d.interpolation ?? 'linear',
          },
        }
      : {}),
    ...(p.texture
      ? {
          texture: p.texture,
          uvScale: p.uvScale ?? [1, 1],
          uvOffset: p.uvOffset ?? [0, 0],
          textureWrap: p.textureWrap ?? 'repeat',
          textureFilter: p.textureFilter ?? 'linear',
        }
      : {}),
    baseColor:
      p.baseColor ?? (color.slice(0, 3).map((v) => Math.min(1, Math.max(0, v))) as unknown as Vec3),
    glossiness: p.glossiness ?? 0.5,
    reflectivity: p.reflectivity ?? ((ior - 1) / (ior + 1)) ** 2,
    metallicity: p.metallicity ?? 0,
    transmission: p.transmission ?? 0,
    ior,
    emission: p.emission ?? [0, 0, 0],
  };
}
export function snapshotMaterial(value: unknown): SurfaceMaterial {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    invalid('Invalid resolved material');
  const { model, ...patch } = value as Record<string, unknown>;
  if (model !== 'surface-v1') invalid('Unknown material model');
  const validated = validateMaterialPatch(patch);
  const d = validated.displacement;
  if (
    d &&
    (!d.image ||
      d.amplitude === undefined ||
      d.midpoint === undefined ||
      d.subdivision === undefined ||
      d.interpolation === undefined)
  )
    invalid('Incomplete displacement descriptor');
  if (
    Object.keys(patch).length !== (patch.texture ? 12 : 7) + (d ? 1 : 0) ||
    ![
      'baseColor',
      'glossiness',
      'reflectivity',
      'metallicity',
      'transmission',
      'ior',
      'emission',
    ].every((key) => Object.hasOwn(patch, key))
  )
    invalid('Resolved material requires all seven properties');
  return resolveValidated(validated, [0, 0, 0, 0]);
}
