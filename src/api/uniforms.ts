import { ModelerError } from './errors.js';
import type { ShaderUniforms } from './types.js';

function invalid(message: string): never {
  throw new ModelerError('API-E004', message);
}
function entries(values: ShaderUniforms) {
  if (
    !values ||
    typeof values !== 'object' ||
    ![null, Object.prototype].includes(Object.getPrototypeOf(values))
  )
    invalid('Expected a plain uniforms record');
  return Object.keys(values).sort();
}
function slot(value: ShaderUniforms[string] | undefined) {
  if (typeof value === 'boolean') return { type: 'bool', data: [Number(value)] };
  const data =
    typeof value === 'number'
      ? [value]
      : Array.isArray(value) && value.length >= 2 && value.length <= 4
        ? Array.from(value)
        : [];
  if (!data.length || !data.every((x) => typeof x === 'number' && Number.isFinite(Math.fround(x))))
    invalid('Expected a float32 scalar, vector or boolean');
  return { type: data.length === 1 ? 'float' : `vec${data.length}`, data };
}

export class Uniforms {
  private readonly schema = new Map<string, { index: number; type: string }>();
  data?: Float32Array;
  constructor(values: ShaderUniforms = {}) {
    const names = entries(values);
    if (!names.length) return;
    if (names.length > 16) invalid('Expected at most 16 shader uniforms');
    this.data = new Float32Array(64);
    for (const [index, name] of names.entries()) {
      if (!/^[A-Za-z][A-Za-z0-9_]{0,31}$/.test(name) || name.includes('__'))
        invalid('Invalid shader uniform name');
      const { type, data } = slot(values[name]);
      this.schema.set(name, { index, type });
      this.data.set(data, index * 4);
    }
  }
  patch(values: ShaderUniforms) {
    const names = entries(values);
    if (!names.length) return false;
    const next = this.data?.slice();
    for (const name of names) {
      const item = this.schema.get(name);
      const { type, data } = slot(values[name]);
      if (!next || !item || type !== item.type)
        invalid(`Unknown or mismatched shader uniform: ${name}`);
      next.set(data, item.index * 4);
    }
    if (next) this.data = next;
    return true;
  }
  shader(source: string, kind: 'glsl' | 'wgsl' | 'post') {
    if (!this.data || typeof source !== 'string' || !source.trim()) return source;
    const gl = kind === 'glsl';
    const prefix = gl ? '' : kind === 'wgsl' ? 'state.' : 'postState.';
    const declarations = gl ? ['uniform vec4 modelerInputs[16];'] : [];
    for (const [name, { index, type }] of this.schema) {
      const swizzle =
        type === 'bool' ? 'x != 0.0' : type === 'float' ? 'x' : 'xyzw'.slice(0, Number(type[3]));
      const result = gl
        ? `${type} app_${name}()`
        : `fn app_${name}()->${type === 'float' ? 'f32' : type === 'bool' ? 'bool' : `${type}<f32>`}`;
      declarations.push(`${result}{return ${prefix}modelerInputs[${index}].${swizzle};}`);
    }
    return [...declarations, source].join('\n');
  }
}
