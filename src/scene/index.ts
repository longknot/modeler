import { type EnvironmentMap, snapshotEnvironmentMap } from '../environment/index.js';
import { loadFont } from '../fonts/index.js';
import type { FontResources } from '../fonts/types.js';
import {
  HEIGHT_MAP_LIMIT,
  HEIGHT_SAMPLE_LIMIT,
  type HeightMap,
  type HeightMaps,
} from '../geometry/height-map.js';
import type { ModuleResolver } from '../language/params.js';
import {
  type MeshFormat,
  type MeshResources,
  parseMesh,
  snapshotMeshResources,
} from '../meshes/index.js';
import { shadowOptions } from '../render/shadows.js';
import type { ShaderSources } from '../render/types.js';
import { decodeRadianceHDR } from './hdr.js';
import { decodeHeightPNG } from './height-png.js';
import { decodeShaderSource } from './shader-source.js';
export { decodeRadianceHDR } from './hdr.js';
export type { EnvironmentImage, EnvironmentMap } from '../environment/index.js';

export interface SceneResource {
  readonly kind:
    | 'font'
    | 'image'
    | 'environment'
    | 'mesh'
    | 'shader'
    | 'audio'
    | 'mdg'
    | 'heightmap';
  readonly params?: Readonly<Record<string, number | boolean | string>>;
  readonly format?: MeshFormat;
  readonly uri: string;
}
export interface SceneAudioTrack {
  readonly resource: string;
  readonly start?: number;
  readonly offset?: number;
  readonly volume?: number;
  readonly loop?: boolean;
  readonly fadeIn?: number;
  readonly fadeOut?: number;
}
export interface SceneAudio {
  readonly tracks: readonly SceneAudioTrack[];
}
export interface SceneEnvironment {
  readonly resource: string;
  readonly intensity?: number;
  readonly rotation?: number;
}
export interface SceneShaderReferences {
  readonly webgl2?: { readonly vertex: string; readonly fragment: string };
  readonly webgpu?: string;
}
export interface SceneShaders {
  readonly webgl2?: ShaderSources;
  readonly webgpu?: string;
}
export interface SceneRender {
  readonly shadows?: false | import('../render/types.js').ShadowOptions;
  readonly shaders?: SceneShaderReferences;
  readonly environment?: SceneEnvironment;
}
export interface ScenePreset {
  readonly title?: string;
  readonly description?: string;
  readonly thumbnail?: { readonly resource: string; readonly alt?: string };
  readonly render?: SceneRender;
}
export interface SceneManifest {
  readonly audio?: SceneAudio;
  readonly version: 1;
  readonly source: string;
  readonly title?: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly thumbnail?: { readonly resource: string; readonly alt?: string };
  readonly resources?: Readonly<Record<string, SceneResource>>;
  readonly presets?: Readonly<Record<string, ScenePreset>>;
  readonly render?: SceneRender;
}
export type SceneResourceLoader = (absoluteURI: string) => Promise<Uint8Array>;
export interface SceneLoadOptions {
  readonly baseURL?: string;
  readonly load?: SceneResourceLoader;
}
export interface SceneEnvironmentLoadOptions extends SceneLoadOptions {
  readonly preset?: string;
}
export interface SceneDiagnostic {
  readonly code: 'API-E006' | 'API-E007';
  readonly message: string;
}
export type SceneResult<T> =
  | { readonly ok: true; readonly value: T; readonly diagnostics: readonly [] }
  | { readonly ok: false; readonly value: null; readonly diagnostics: readonly SceneDiagnostic[] };
export interface LoadedScene {
  /** Resolves only named MDG resources prepared by this load. */
  readonly resolver?: ModuleResolver;
  readonly meshes?: MeshResources;
  readonly heightMaps?: HeightMaps;
  readonly manifest: SceneManifest;
  readonly source: string;
  readonly fonts: FontResources;
}
const LIMIT = 16 * 1024 * 1024;
const success = <T>(value: T): SceneResult<T> => ({ ok: true, value, diagnostics: [] });
function failure<T>(code: SceneDiagnostic['code'], error: unknown): SceneResult<T> {
  return {
    ok: false,
    value: null,
    diagnostics: [{ code, message: error instanceof Error ? error.message : String(error) }],
  };
}
function object(value: unknown, fields: readonly string[], label: string): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error(`${label}: expected object`);
  for (const key of Object.keys(value))
    if (!fields.includes(key)) throw Error(`${label}: unknown field ${key}`);
  return value as Record<string, unknown>;
}
function text(value: unknown, label: string, nonempty = false): asserts value is string {
  if (typeof value !== 'string' || (nonempty && !value.length))
    throw Error(`${label}: expected ${nonempty ? 'nonempty ' : ''}string`);
}
function entries(value: unknown, label: string): [string, unknown][] {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw Error(`${label}: expected map`);
  return Object.entries(value);
}
function reference(
  value: unknown,
  kind: SceneResource['kind'],
  resources: Record<string, unknown>,
): void {
  text(value, 'resource reference', true);
  if (!Object.hasOwn(resources, value) || (resources[value] as SceneResource).kind !== kind)
    throw Error(`Expected ${kind} resource: ${value}`);
}
function audio(value: unknown, resources: Record<string, unknown>): void {
  const { tracks } = object(value, ['tracks'], 'audio');
  if (!Array.isArray(tracks) || tracks.length === 0) throw Error('audio: expected nonempty tracks');
  const numbers = ['start', 'offset', 'volume', 'fadeIn', 'fadeOut'];
  for (const [index, item] of tracks.entries()) {
    const label = `audio.tracks[${index}]`;
    const track = object(item, ['resource', 'loop', ...numbers], label);
    reference(track.resource, 'audio', resources);
    if (Object.hasOwn(track, 'loop') && typeof track.loop !== 'boolean')
      throw Error(`${label}.loop: expected boolean`);
    for (const key of numbers) {
      if (!Object.hasOwn(track, key)) continue;
      const n = track[key];
      if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || (key === 'volume' && n > 1))
        throw Error(`${label}.${key}: invalid value`);
    }
  }
}
function render(value: unknown, resources: Record<string, unknown>): void {
  const r = object(value, ['environment', 'shaders', 'shadows'], 'render');
  if (Object.hasOwn(r, 'shadows')) shadowOptions(r.shadows as SceneRender['shadows']);
  if (Object.hasOwn(r, 'shaders')) {
    const group = object(r.shaders, ['webgl2', 'webgpu'], 'render.shaders');
    if (!Object.keys(group).length) throw Error('Expected at least one shader variant');
    if (Object.hasOwn(group, 'webgl2')) {
      const pair = object(group.webgl2, ['vertex', 'fragment'], 'webgl2');
      reference(pair.vertex, 'shader', resources);
      reference(pair.fragment, 'shader', resources);
    }
    if (Object.hasOwn(group, 'webgpu')) reference(group.webgpu, 'shader', resources);
  }
  if (Object.hasOwn(r, 'environment')) {
    const e = object(r.environment, ['resource', 'intensity', 'rotation'], 'environment');
    reference(e.resource, 'environment', resources);
    for (const key of ['intensity', 'rotation']) {
      if (
        Object.hasOwn(e, key) &&
        (typeof e[key] !== 'number' ||
          !Number.isFinite(e[key]) ||
          (key === 'intensity' && e[key] < 0))
      )
        throw Error(`Invalid environment ${key}`);
    }
  }
}
/** Parse metadata only: no resource loading or renderer initialization. */
export function parseSceneManifest(json: string): SceneResult<SceneManifest> {
  try {
    const m = object(
      JSON.parse(json),
      [
        'version',
        'source',
        'resources',
        'audio',
        'presets',
        'render',
        'title',
        'description',
        'tags',
        'thumbnail',
      ],
      'manifest',
    );
    if (m.version !== 1) throw Error('Expected manifest version 1');
    text(m.source, 'source', true);
    const resources = Object.hasOwn(m, 'resources')
      ? Object.fromEntries(entries(m.resources, 'resources'))
      : {};
    let heightCount = 0;
    for (const [name, value] of Object.entries(resources)) {
      text(name, 'resource name', true);
      const r = object(value, ['kind', 'uri', 'format', 'params'], `resource ${name}`);
      if (
        typeof r.kind !== 'string' ||
        !['font', 'image', 'environment', 'mesh', 'shader', 'audio', 'mdg', 'heightmap'].includes(
          r.kind,
        )
      )
        throw Error(`Invalid resource kind: ${name}`);
      if (r.kind === 'heightmap' && (name.length > 256 || ++heightCount > HEIGHT_MAP_LIMIT))
        throw Error('Height maps require names up to 256 characters and at most 16 entries');
      if (r.kind === 'mesh') {
        if (name.length > 256 || !['obj', 'stl'].includes(r.format as string))
          throw Error(`Mesh ${name} requires obj/stl format and name<=256`);
      } else if (r.format !== undefined) throw Error('format is only valid for mesh resources');
      if (Object.hasOwn(r, 'params')) {
        if (r.kind !== 'mdg') throw Error(`Resource ${name}: params require an MDG module`);
        for (const [key, value] of entries(r.params, `resource ${name} params`)) {
          if (
            !key ||
            !(typeof value === 'boolean' || typeof value === 'string' || Number.isFinite(value))
          )
            throw Error(`Resource ${name}: invalid parameter "${key}"`);
        }
      }
      text(r.uri, `resource ${name} uri`, true);
    }
    for (const key of ['title', 'description']) if (Object.hasOwn(m, key)) text(m[key], key);
    if (Object.hasOwn(m, 'tags')) {
      if (!Array.isArray(m.tags)) throw Error('tags: expected array');
      for (const tag of m.tags) {
        text(tag, 'tag', true);
        if (!tag.trim()) throw Error('tag: expected nonblank string');
      }
    }
    if (Object.hasOwn(m, 'thumbnail')) {
      const t = object(m.thumbnail, ['resource', 'alt'], 'thumbnail');
      reference(t.resource, 'image', resources);
      if (Object.hasOwn(t, 'alt')) text(t.alt, 'alt');
    }
    if (Object.hasOwn(m, 'audio')) audio(m.audio, resources);
    if (Object.hasOwn(m, 'render')) render(m.render, resources);
    if (Object.hasOwn(m, 'presets'))
      for (const [name, value] of entries(m.presets, 'presets')) {
        text(name, 'preset name', true);
        const p = object(value, ['title', 'description', 'thumbnail', 'render'], `preset ${name}`);
        for (const key of ['title', 'description']) if (Object.hasOwn(p, key)) text(p[key], key);
        if (Object.hasOwn(p, 'thumbnail')) {
          const t = object(p.thumbnail, ['resource', 'alt'], 'thumbnail');
          reference(t.resource, 'image', resources);
          if (Object.hasOwn(t, 'alt')) text(t.alt, 'alt');
        }
        if (Object.hasOwn(p, 'render')) render(p.render, resources);
      }
    return success(m as unknown as SceneManifest);
  } catch (error) {
    return failure('API-E006', error);
  }
}
function snapshot(manifest: SceneManifest): SceneResult<SceneManifest> {
  try {
    return parseSceneManifest(JSON.stringify(manifest));
  } catch (error) {
    return failure('API-E006', error);
  }
}
function dataBytes(uri: string): Uint8Array {
  const comma = uri.indexOf(',');
  if (comma < 0) throw Error('Malformed data URI');
  const header = uri.slice(5, comma);
  const payload = uri.slice(comma + 1);
  if (/;base64$/i.test(header)) {
    if (payload.length > 4 * Math.ceil(LIMIT / 3)) throw Error('Resource exceeds 16MiB');
    if (payload.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(payload))
      throw Error('Malformed base64');
    const decoded = atob(payload);
    if (btoa(decoded) !== payload) throw Error('Noncanonical base64');
    return Uint8Array.from(decoded, (c) => c.charCodeAt(0));
  }
  if (payload.length > LIMIT * 3) throw Error('Resource exceeds 16MiB');
  const output = new Uint8Array(Math.min(payload.length, LIMIT));
  let length = 0;
  for (let i = 0; i < payload.length; i++) {
    if (length === LIMIT) throw Error('Resource exceeds 16MiB');
    const c = payload.charCodeAt(i);
    if (c === 37) {
      const hex = payload.slice(i + 1, i + 3);
      if (!/^[\da-f]{2}$/i.test(hex)) throw Error('Malformed data URI escape');
      output[length++] = Number.parseInt(hex, 16);
      i += 2;
    } else {
      if (c > 127) throw Error('Data URI requires ASCII or percent escapes');
      output[length++] = c;
    }
  }
  return output.slice(0, length);
}
async function readBytes(uri: string, options: SceneLoadOptions): Promise<Uint8Array> {
  let bytes: Uint8Array;
  if (/^data:/i.test(uri)) bytes = dataBytes(uri);
  else {
    const absolute = new URL(uri, options.baseURL).href;
    if (!options.load) throw Error(`No resource loader supplied for ${absolute}`);
    bytes = await options.load(absolute);
  }
  if (!(bytes instanceof Uint8Array)) throw Error('Resource loader must return Uint8Array');
  if (bytes.byteLength > LIMIT) throw Error('Resource exceeds 16MiB');
  return Uint8Array.from(bytes);
}
/** Resolve one named resource; images and environments remain opaque bytes. */
export async function loadSceneResource(
  manifest: SceneManifest,
  name: string,
  options: SceneLoadOptions = {},
): Promise<SceneResult<Uint8Array>> {
  const checked = snapshot(manifest);
  if (!checked.ok) return checked;
  const resources = checked.value.resources ?? {};
  if (!Object.hasOwn(resources, name)) return failure('API-E006', `Unknown resource: ${name}`);
  try {
    return success(await readBytes((resources[name] as SceneResource).uri, { ...options }));
  } catch (error) {
    return failure(
      'API-E007',
      `${name}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}
/** Prepare the source and eager resources without compiling or activating a scene. */
export async function loadScene(
  manifest: SceneManifest,
  options: SceneLoadOptions = {},
): Promise<SceneResult<LoadedScene>> {
  const checked = snapshot(manifest);
  if (!checked.ok) return checked;
  const accepted = checked.value;
  const settings = { ...options };
  try {
    const source = new TextDecoder('utf-8', { fatal: true }).decode(
      await readBytes(accepted.source, settings),
    );
    const modules = new Map<string, { source: string; params: SceneResource['params'] }>();
    const fonts: Record<string, FontResources[string]> = Object.create(null);
    const meshes: Record<string, MeshResources[string]> = Object.create(null);
    const heightMaps: Record<string, HeightMap> = Object.create(null);
    let remaining = HEIGHT_SAMPLE_LIMIT;
    const meshNames = Object.values(accepted.resources ?? {}).filter(
      (resource) => resource.kind === 'mesh',
    );
    if (meshNames.length > 16) throw Error('MSH-E002: at most16 mesh resources');
    let meshTriangles = 0;
    for (const [name, resource] of Object.entries(accepted.resources ?? {})) {
      if (resource.kind === 'mesh') {
        const bytes = await readBytes(resource.uri, settings);
        const decoded = parseMesh(bytes, resource.format as MeshFormat);
        if (!decoded.ok)
          throw Error(`${name}: ${decoded.diagnostics[0].code}: ${decoded.diagnostics[0].message}`);
        meshTriangles += decoded.mesh.positions.length / 9;
        if (meshTriangles > 200000) throw Error('MSH-E002: mesh source triangle budget exceeded');
        meshes[name] = decoded.mesh;
        continue;
      }
      if (resource.kind !== 'font' && resource.kind !== 'mdg' && resource.kind !== 'heightmap')
        continue;
      try {
        const bytes = await readBytes(resource.uri, settings);
        if (resource.kind === 'heightmap') {
          const map = await decodeHeightPNG(bytes, remaining);
          remaining -= map.data.length;
          heightMaps[name] = map;
          continue;
        }
        if (resource.kind === 'mdg') {
          modules.set(name, {
            source: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
            params: resource.params && Object.freeze({ ...resource.params }),
          });
          continue;
        }
        const font = loadFont(bytes.buffer as ArrayBuffer);
        if (!font.ok) throw Error(font.diagnostics[0]?.message ?? 'Invalid font');
        fonts[name] = font.font;
      } catch (error) {
        throw Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    return success({
      manifest: accepted,
      source,
      fonts,
      ...(modules.size
        ? {
            resolver: {
              resolve: (key: string) => modules.get(key)?.source,
              resolveParams: (key: string) => modules.get(key)?.params,
            },
          }
        : {}),
      ...(Object.keys(heightMaps).length ? { heightMaps } : {}),
      ...(Object.keys(meshes).length ? { meshes: snapshotMeshResources(meshes) } : {}),
    });
  } catch (error) {
    return failure('API-E007', error);
  }
}
/** Opt-in browser adapter. Pass as SceneLoadOptions.load to enable fetching. */
export async function fetchSceneResource(absoluteURI: string): Promise<Uint8Array> {
  const response = await fetch(absoluteURI);
  if (!response.ok) throw Error(`Resource HTTP ${response.status}: ${absoluteURI}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** Explicitly prepare only the chosen environment; loadScene remains lazy. */
export async function loadSceneEnvironment(
  manifest: SceneManifest,
  options: SceneEnvironmentLoadOptions = {},
): Promise<SceneResult<EnvironmentMap | null>> {
  const checked = snapshot(manifest);
  if (!checked.ok) return checked;
  const settings = { ...options };
  const accepted = checked.value;
  let environment = accepted.render?.environment;
  if (settings.preset !== undefined) {
    if (
      typeof settings.preset !== 'string' ||
      !Object.hasOwn(accepted.presets ?? {}, settings.preset)
    )
      return failure('API-E006', `Unknown preset: ${settings.preset}`);
    environment = accepted.presets?.[settings.preset]?.render?.environment ?? environment;
  }
  if (!environment) return success(null);
  try {
    const resource = await loadSceneResource(accepted, environment.resource, settings);
    if (!resource.ok) return resource;
    const decoded = decodeRadianceHDR(resource.value);
    if (!decoded.ok) return decoded;
    return success(
      snapshotEnvironmentMap({
        ...decoded.value,
        intensity: environment.intensity ?? 1,
        rotation: environment.rotation ?? 0,
      }),
    );
  } catch (error) {
    return failure('API-E007', error);
  }
}

/** Resolve only the requested shader group as text. Compilation is a host decision. */
export async function loadSceneShaders(
  manifest: SceneManifest,
  options: SceneLoadOptions & { readonly preset?: string } = {},
): Promise<SceneResult<SceneShaders | null>> {
  const checked = snapshot(manifest);
  if (!checked.ok) return checked;
  const { preset, ...settings } = options;
  const { presets, render, resources } = checked.value;
  if (preset !== undefined && (typeof preset !== 'string' || !Object.hasOwn(presets ?? {}, preset)))
    return failure('API-E006', `Unknown preset: ${preset}`);
  const group =
    (preset === undefined ? undefined : presets?.[preset]?.render?.shaders) ?? render?.shaders;
  if (!group) return success(null);
  const sources = new Map<string, string>();
  async function source(name: string): Promise<string> {
    const cached = sources.get(name);
    if (cached !== undefined) return cached;
    try {
      const bytes = await readBytes((resources?.[name] as SceneResource).uri, settings);
      const text = decodeShaderSource(bytes);
      sources.set(name, text);
      return text;
    } catch (error) {
      throw Error(`${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  try {
    return success({
      ...(group.webgl2
        ? {
            webgl2: {
              vertex: await source(group.webgl2.vertex),
              fragment: await source(group.webgl2.fragment),
            },
          }
        : {}),
      ...(group.webgpu ? { webgpu: await source(group.webgpu) } : {}),
    });
  } catch (error) {
    return failure('API-E007', error);
  }
}
