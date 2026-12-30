import type {
  CommandStream,
  IsosurfaceDef,
  LineProfile,
  LineProfilePoint,
  Quat,
  Rule,
  Vec3,
  Vec4,
} from '../ir/index.js';
import { validPolygonStarts } from '../ir/polygons.js';
import { definitionField, marchingCubes } from '../isosurfaces/index.js';
import type { IsosurfaceMesh } from '../isosurfaces/index.js';
import {
  type Displacement,
  LEGACY_MATERIAL_ID,
  type MaterialPatch,
  type SurfaceMaterial,
  resolveMaterial,
  validateMaterialPatch,
} from '../materials/index.js';
import { normalizeQuat, rotateVector } from '../math/quaternions.js';
import {
  EPSILON,
  addScaled,
  cross,
  dot,
  length,
  lerp,
  lerpVec3,
  lerpVec4,
  normalize,
  subtract,
} from '../math/vectors.js';
import { type MeshData, MeshError, snapshotMeshResources } from '../meshes/index.js';
import { BALL_TRIANGLES, ballMesh } from './ball-mesh.js';
import { validateBevelShell } from './bevel-shell.js';
import { bevelRings } from './bevel.js';
import { compoundBevelRings } from './compound-bevel.js';
import { tryTriangulateCap } from './compound-cap.js';
import { compoundProfile, polygonCaps } from './compound-profile.js';
import { displace } from './displacement.js';
import { edgeCollapseBevel } from './edge-collapse-bevel.js';
import { HeightError, heightSampler, snapshotHeightMaps } from './height-map.js';
import {
  type CornerSource,
  type IntermediateResult,
  type ProfilePlacement,
  indexGeometry,
  packGeometry,
} from './intermediate.js';
import { smoothstep } from './math.js';
import type { AnalyticPrimitive } from './primitives.js';
import { quantizedCapTriangles } from './quantized-cap.js';
import { type SweepTemplate, createSweepTemplate } from './shared.js';
import { combineSolids, prepareSolid, solidBuffers } from './solids/index.js';
import type { SolidSession } from './solids/kernel.js';
import { manifoldSession } from './solids/manifold.js';
import type { GeometryDiagnostic, GeometryOptions, GeometryResult } from './types.js';

export type {
  GeometryBuffers,
  GeometryDiagnostic,
  GeometryOptions,
  GeometryResult,
} from './types.js';
export { smoothstep } from './math.js';
export type { AnalyticPrimitive, BallPrimitive } from './primitives.js';

import { BONE_CAP } from './constants.js';
export { BONE_CAP } from './constants.js';
export const SEGMENT_WIDTH = 1;
export const BLEND_STEPS = 8;
export const ZERO_LENGTH_EPSILON = EPSILON;

const STRAIGHT_COMMANDS: ReadonlySet<string> = new Set(['LINETO', 'SLINETO', 'ALINETO', 'AMOVETO']);

class GeometryFailure extends Error {
  readonly diagnostic: GeometryDiagnostic;

  constructor(diagnostic: GeometryDiagnostic) {
    super(diagnostic.message);
    this.name = 'GeometryFailure';
    this.diagnostic = diagnostic;
  }
}

function fail(code: string, message: string, commandIndex?: number): never {
  throw new GeometryFailure(
    commandIndex === undefined ? { code, message } : { code, message, commandIndex },
  );
}

interface PathInfo {
  first: number;
  last: number;
  profiled: boolean;
  profileKey: string | null | undefined;
  mixed: boolean;
}

type PathMap = Map<number, PathInfo>;

type Placement = (frame: BuildFrame) => ReturnType<typeof solidBuffers>;

interface BuildFrame {
  readonly material?: MaterialPatch;
  readonly position: Vec3;
  readonly orientation: Quat;
  readonly scale: number;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone: number;
}

function solidDiagnostic(diagnostics: readonly GeometryDiagnostic[]): GeometryDiagnostic {
  return diagnostics[0] ?? { code: 'GEO-E010', message: 'Invalid solid' };
}
function triple(values: Float32Array, i: number): Vec3 {
  return [values[i] ?? 0, values[i + 1] ?? 0, values[i + 2] ?? 0];
}
function quad(values: Float32Array, i: number): Vec4 {
  return [values[i] ?? 0, values[i + 1] ?? 0, values[i + 2] ?? 0, values[i + 3] ?? 0];
}
class Builder {
  readonly materialTable: SurfaceMaterial[] = [];
  readonly materialIds: number[] = [];
  private readonly materialKeys = new Map<string, number>();
  private materialSeen = false;

  readonly positions: number[] = [];
  readonly normals: number[] = [];
  readonly colors: number[] = [];
  readonly weights: number[] = [];
  readonly bones: number[] = [];
  readonly primitives: AnalyticPrimitive[] = [];

  intern(resolved: SurfaceMaterial, commandIndex: number): number {
    this.materialSeen = true;
    const key = JSON.stringify(resolved);
    const existing = this.materialKeys.get(key);
    if (existing !== undefined) return existing;
    const id = this.materialTable.length;
    if (id >= LEGACY_MATERIAL_ID) fail('MAT-E003', 'Material table exhausted', commandIndex);
    this.materialTable.push(resolved);
    this.materialKeys.set(key, id);
    return id;
  }

  emit(
    position: Vec3,
    normal: Vec3,
    color: Vec4,
    weight: Vec4,
    bone: number,
    commandIndex: number,
    material?: MaterialPatch,
    parentId?: number,
  ): void {
    if (material !== undefined) this.materialSeen = true;
    if (this.positions.length % 12 === 0) {
      this.materialIds.push(
        parentId ??
          (material === undefined
            ? LEGACY_MATERIAL_ID
            : this.intern(resolveMaterial(material, color), commandIndex)),
      );
    }
    assertFloat32(position, commandIndex, 'position');
    assertFloat32(normal, commandIndex, 'normal');
    assertFloat32(color, commandIndex, 'colour');
    assertFloat32(weight, commandIndex, 'weight');
    this.positions.push(position[0], position[1], position[2], 1);
    this.normals.push(normal[0], normal[1], normal[2]);
    this.colors.push(color[0], color[1], color[2], color[3]);
    this.weights.push(weight[0], weight[1], weight[2], weight[3]);
    this.bones.push(bone);
  }

  solid(frame: BuildFrame, place: Placement, index: number, remaining: number): number {
    if (this.positions.length % 12 !== 0)
      fail('GEO-E001', 'Solid requires complete preceding triangles', index);
    if (frame.scale === 0) return 0;
    const result = place(frame);
    if (!result.ok)
      throw new GeometryFailure({ ...solidDiagnostic(result.diagnostics), commandIndex: index });
    const { positions, normals, colors, weights, materials, materialIds } = result.value;
    const count = positions.length / 12;
    if (count > remaining) fail('GEO-E010', 'Expanded solid triangle budget exceeded', index);
    const patches = materials?.map(({ model: _model, ...patch }) => patch);
    for (let i = 0; i < positions.length; i += 4) {
      const j = (i * 3) / 4;
      const id = materialIds?.[Math.floor(i / 12)] ?? LEGACY_MATERIAL_ID;
      this.emit(
        triple(positions, i),
        triple(normals, j),
        addVec4(frame.color, quad(colors, i)),
        addVec4(frame.weight, quad(weights, i)),
        frame.bone,
        index,
        id === LEGACY_MATERIAL_ID ? frame.material : patches?.[id],
      );
    }
    return count;
  }

  mesh(frame: BuildFrame, mesh: MeshData, index: number): void {
    if (this.positions.length % 12 !== 0)
      fail('GEO-E001', 'MESH requires complete preceding triangle triples', index);
    if (frame.material?.texture && !mesh.uvs)
      throw new MeshError('MSH-E004', 'Textured mesh requires supplied OBJ UV coordinates');
    if (frame.scale === 0) return;
    const order = frame.scale < 0 ? [0, 2, 1] : [0, 1, 2];
    for (let triangle = 0; triangle < mesh.positions.length / 9; triangle++)
      for (const corner of order) {
        const vertex = triangle * 3 + corner;
        const offset = vertex * 3;
        const local: Vec3 = [
          mesh.positions[offset] ?? 0,
          mesh.positions[offset + 1] ?? 0,
          mesh.positions[offset + 2] ?? 0,
        ];
        const point = rotateVector(frame.orientation, multiplyVec3(local, frame.scale));
        const normal = transformNormal(
          frame.orientation,
          [mesh.normals[offset] ?? 0, mesh.normals[offset + 1] ?? 0, mesh.normals[offset + 2] ?? 0],
          Math.sign(frame.scale),
          index,
        );
        this.emit(
          [
            point[0] + frame.position[0],
            point[1] + frame.position[1],
            point[2] + frame.position[2],
          ],
          normal,
          frame.color,
          [
            (mesh.uvs?.[vertex * 2] ?? 0) + frame.weight[0],
            (mesh.uvs?.[vertex * 2 + 1] ?? 0) + frame.weight[1],
            frame.weight[2],
            frame.weight[3],
          ],
          frame.bone,
          index,
          frame.material,
        );
      }
  }

  ball(frame: BuildFrame, index: number): void {
    const orientation = frame.orientation;
    const radius = Math.abs(frame.scale);
    if (this.positions.length % 12 !== 0)
      fail('GEO-E001', 'BALL requires complete preceding triangle triples', index);
    const firstTriangle = this.positions.length / 12;
    for (const { direction: local, u, v } of ballMesh()) {
      const n = rotateVector(orientation, local);
      const position: Vec3 = [
        frame.position[0] + n[0] * radius,
        frame.position[1] + n[1] * radius,
        frame.position[2] + n[2] * radius,
      ];
      const weight: Vec4 = frame.material?.texture
        ? [u + frame.weight[0], v + frame.weight[1], frame.weight[2], frame.weight[3]]
        : frame.weight;
      this.emit(position, n, frame.color, weight, frame.bone, index, frame.material);
    }
    this.primitives.push({
      kind: 'ball',
      center: [...frame.position],
      radius,
      color: [...frame.color],
      weight: [...frame.weight],
      bone: frame.bone,
      ...(frame.material === undefined
        ? {}
        : { materialId: this.materialIds[firstTriangle] as number }),
      firstTriangle,
      triangleCount: BALL_TRIANGLES,
    });
  }

  bevelCheckpoint(): number {
    return this.positions.length;
  }

  validateBevelSince(start: number, index: number): void {
    try {
      validateBevelShell(this.positions, start);
    } catch (error) {
      fail('GEO-E005', error instanceof Error ? error.message : 'Invalid bevel shell', index);
    }
  }

  profileVertex(frame: BuildFrame, point: LineProfilePoint, index: number): ProfileVertex {
    return profileVertex(frame, point, index);
  }

  validate(): void {
    if (this.materialSeen && this.positions.length % 12 !== 0)
      fail('MAT-E003', 'Material geometry requires complete triangle triples');
  }
}

// Track placement by the identity of the position tuple, before winding
// changes and cap emission. Coincident corners may have different sources.
class IndexedBuilder extends Builder {
  readonly sources: CornerSource[] = [];
  private readonly placements = new WeakMap<Vec3, ProfilePlacement>();

  override profileVertex(frame: BuildFrame, point: LineProfilePoint, index: number): ProfileVertex {
    const vertex = profileVertex(frame, point, index);
    this.placements.set(vertex.position, {
      local: point.position,
      translation: frame.position,
      orientation: frame.orientation,
      scale: frame.scale,
    });
    return vertex;
  }

  override emit(...args: Parameters<Builder['emit']>): void {
    super.emit(...args);
    const profile = this.placements.get(args[0]);
    const commandIndex = args[5];
    this.sources.push(profile ? { commandIndex, profile } : { commandIndex });
  }
}

function validateBall(frame: BuildFrame, index: number) {
  assertFloat32(
    [...frame.position, ...frame.color, ...frame.weight, frame.scale],
    index,
    'BALL attributes',
  );
  const radius = Math.abs(frame.scale);
  if (radius === 0) return;
  if (Math.fround(radius) === 0) fail('GEO-E003', 'BALL radius underflows Float32', index);
  assertFloat32(
    frame.position.flatMap((v) => [v - radius, v + radius]),
    index,
    'BALL bounds',
  );
}

function assertFloat32(values: readonly number[], commandIndex: number, what: string): void {
  for (const value of values) {
    if (!Number.isFinite(Math.fround(value))) {
      fail('GEO-E003', `Non-finite ${what} in geometry`, commandIndex);
    }
  }
}

export function buildGeometry(
  stream: CommandStream,
  options?: GeometryOptions,
  sweeps?: ReadonlyMap<number, Rule>,
): GeometryResult {
  try {
    const builder = new Builder();
    build(builder, stream, options, sweeps);
    return {
      ok: true,
      buffers: packGeometry(builder, Float32Array.from(builder.positions)),
      diagnostics: [],
    };
  } catch (error) {
    return { ok: false, buffers: null, diagnostics: [geometryDiagnostic(error)] };
  }
}

export function buildIntermediateGeometry(
  stream: CommandStream,
  options?: GeometryOptions,
  sweeps?: ReadonlyMap<number, Rule>,
): IntermediateResult {
  try {
    const builder = new IndexedBuilder();
    build(builder, stream, options, sweeps);
    if (builder.sources.length % 3 !== 0)
      fail('GEO-E007', 'Intermediate geometry requires complete triangle triples');
    return { ok: true, mesh: indexGeometry(builder, builder.sources), diagnostics: [] };
  } catch (error) {
    return { ok: false, mesh: null, diagnostics: [geometryDiagnostic(error)] };
  }
}

function geometryDiagnostic(error: unknown): GeometryDiagnostic {
  if (error instanceof MeshError || error instanceof HeightError)
    return { code: error.code, message: error.message };
  if (error instanceof GeometryFailure) return error.diagnostic;
  return {
    code: 'GEO-E001',
    message: error instanceof Error ? error.message : 'Invalid geometry input',
  };
}

// The stream contains only demanded dependencies in topological order.
// Keep exact intermediate results even if they could not be drawn alone.
function buildSolids<T>(kernel: SolidSession<T>, stream: CommandStream, options?: GeometryOptions) {
  const values = new Map<string, T>();
  function get(name: string | undefined) {
    const value = name === undefined ? undefined : values.get(name);
    if (value === undefined) fail('GEO-E010', `Missing solid "${name}"`);
    return value;
  }
  for (const entry of stream.solidSources ?? []) {
    if (
      entry.stream.solidOperations ||
      entry.stream.solidSources ||
      entry.stream.commands.some((c) => c.kind === 'solid')
    )
      fail('GEO-E010', 'Nested solid source');
    const built = buildIntermediateGeometry(entry.stream, options);
    if (!built.ok) throw new GeometryFailure(solidDiagnostic(built.diagnostics));
    const prepared = kernel.prepareSolid(built.mesh);
    if (!prepared.ok) throw new GeometryFailure(solidDiagnostic(prepared.diagnostics));
    values.set(entry.name, prepared.value);
  }
  for (const { name, op, operands } of stream.solidOperations ?? []) {
    const a = get(operands[0]);
    if (op === 'solid') {
      values.set(name, a);
      continue;
    }
    const result = kernel.combineSolids(op, a, get(operands[1]));
    if (!result.ok) throw new GeometryFailure(solidDiagnostic(result.diagnostics));
    values.set(name, result.value);
  }
  return (name: string): Placement => {
    const value = get(name);
    return (frame) => kernel.solidBuffers(value, frame);
  };
}

function build(
  builder: Builder,
  input: unknown,
  options: GeometryOptions | undefined,
  sweeps?: ReadonlyMap<number, Rule>,
): void {
  const stream = asRecord(input, 'CommandStream');
  if (!Array.isArray(stream.commands)) {
    fail('GEO-E001', 'CommandStream.commands must be an array');
  }
  const commands = stream.commands as readonly unknown[];
  const meshes = options?.meshes === undefined ? undefined : snapshotMeshResources(options.meshes);
  const heights =
    options?.heightMaps === undefined || builder instanceof IndexedBuilder
      ? undefined
      : snapshotHeightMaps(options.heightMaps);
  let remaining = 200000;
  let patch: { settings: Displacement; frames: BuildFrame[]; start: number } | undefined;
  function flush(sphere = false) {
    if (!patch || !heights) return;
    const { settings, frames, start } = patch;
    if (!sphere && frames.length % 3 !== 0)
      throw new HeightError('Displacement requires complete VERTEX triples');
    const count = (sphere ? BALL_TRIANGLES : frames.length / 3) * 4 ** settings.subdivision;
    if (count > remaining) throw new HeightError('Displacement triangle budget exceeded');
    remaining -= count;
    let previous = -1;
    let id = LEGACY_MATERIAL_ID;
    displace(
      frames,
      sphere,
      !!frames[0]?.material?.texture,
      settings,
      heightSampler(heights, settings, sphere),
      (source, p, n, color, weight) => {
        const frame = frames[source] as BuildFrame;
        if (source !== previous) {
          id = builder.intern(
            resolveMaterial(frame.material as MaterialPatch, frame.color),
            start + source,
          );
          previous = source;
        }
        builder.emit(p, n, color, weight, frame.bone, start + source, undefined, id);
      },
    );
    patch = undefined;
  }
  function displaced(frame: BuildFrame, index: number, sphere: boolean) {
    // A material introduced on the second or third corner of an ordinary
    // triangle cannot change the first corner's displacement decision.
    if (!heights || (!sphere && builder.positions.length % 12 !== 0)) return false;
    if (patch && patch.frames.length % 3 !== 0) {
      patch.frames.push(frame);
      return true;
    }
    const settings = frame.material?.displacement?.image
      ? resolveMaterial(frame.material, frame.color).displacement
      : undefined;
    if (patch && JSON.stringify(patch.settings) !== JSON.stringify(settings)) flush();
    if (!settings) return false;
    if (builder.positions.length % 12 !== 0)
      throw new HeightError('Displacement requires aligned triangles');
    patch ??= { settings, frames: [], start: index };
    patch.frames.push(frame);
    if (sphere) flush(true);
    return true;
  }
  let meshTriangles = 0;
  let solidTriangles = 0;
  let solids: ReturnType<typeof buildSolids> | undefined;
  let session: ReturnType<typeof manifoldSession> | undefined;
  const defaultProfile = readLineProfile(stream.lineProfile);
  const profiles = readLineProfiles(stream.lineProfiles);
  const paths =
    defaultProfile === null && profiles.size === 0 && !hasProfileSelector(commands)
      ? null
      : collectPathInfo(commands, defaultProfile, profiles);
  const templates = new Map<Rule, SweepTemplate>();
  let placement: SweepPlacement | undefined;
  const isosurfaces: IsosurfaceCache = { definitions: null, meshes: new Map() };
  const visit = (command: unknown, index: number) => {
    const record = asRecord(command, `commands[${index}]`);
    const kind = record.kind;
    if (patch && kind !== 'vertex') flush();
    if (kind === 'solid') {
      if (typeof record.name !== 'string') fail('GEO-E010', 'Invalid solid name', index);
      if (!solids) {
        if (options?.loadManifold) {
          session = manifoldSession(options.loadManifold);
          solids = buildSolids(session, input as CommandStream, options);
        } else
          solids = buildSolids(
            { prepareSolid, combineSolids, solidBuffers },
            input as CommandStream,
            options,
          );
      }
      solidTriangles += builder.solid(
        readFrame(record.frame, index),
        solids(record.name),
        index,
        200000 - solidTriangles,
      );
      return;
    }
    if (kind === 'mesh') {
      const name = record.name;
      if (typeof name !== 'string' || !meshes || !Object.hasOwn(meshes, name))
        throw new MeshError('MSH-E003', `Unknown mesh resource ${String(name)}`);
      const mesh = meshes[name];
      if (!mesh) throw new MeshError('MSH-E003', `Unknown mesh ${name}`);
      const frame = readFrame(record.frame, index);
      meshTriangles += frame.scale === 0 ? 0 : mesh.positions.length / 9;
      if (meshTriangles > 200000)
        throw new MeshError('MSH-E002', 'Expanded mesh triangle budget exceeded');
      builder.mesh(frame, mesh, index);
      return;
    }
    if (kind === 'ball') {
      const frame = readFrame(record.frame, index);
      validateBall(frame, index);
      if (frame.scale !== 0 && !displaced(frame, index, true)) builder.ball(frame, index);
      return;
    }
    if (kind === 'isosurface') {
      const name = record.name;
      if (typeof name !== 'string') {
        fail('GEO-E001', 'Isosurface command name must be a string', index);
      }
      const frame = readFrame(record.frame, index);
      emitIsosurface(builder, frame, name, index, options, isosurfaces);
      return;
    }
    if (kind === 'vertex') {
      const frame = readFrame(record.frame, index);
      if (!displaced(frame, index, false)) emitVertex(builder, frame, index);
      return;
    }
    if (kind === 'segment') {
      const from = readFrame(record.from, index);
      const to = readFrame(record.to, index);
      const commandName = readSegmentName(record, index);
      const profileName = readProfileName(record.profile, index);
      if (placement && index >= placement.end) placement = undefined;
      const rule = sweeps?.get(index);
      if (rule) {
        const profile = profileName === undefined ? defaultProfile : profiles.get(profileName);
        if (
          profile &&
          !profile.cap &&
          !profile.bevel &&
          !profile.contours &&
          profile.points.length >= 2
        ) {
          let template = templates.get(rule);
          if (!template) {
            template = createSweepTemplate(profile, rule.body.items.length - 1);
            templates.set(rule, template);
          }
          placement = { template, end: index + template.segments };
        }
      }
      emitSegment(
        builder,
        from,
        to,
        commandName,
        readPath(record.path, index),
        profileName,
        defaultProfile,
        profiles,
        paths,
        index,
        placement,
      );
      return;
    }
    fail('GEO-E001', `Unknown command kind "${String(kind)}"`, index);
  };
  try {
    commands.forEach(visit);
    flush();
    builder.validate();
  } finally {
    session?.dispose?.();
  }
}

interface IsosurfaceCache {
  definitions: Map<string, IsosurfaceDef> | null;
  readonly meshes: Map<string, IsosurfaceMesh>;
}

function emitIsosurface(
  builder: Builder,
  frame: BuildFrame,
  name: string,
  commandIndex: number,
  options: GeometryOptions | undefined,
  cache: IsosurfaceCache,
): void {
  const orientation = frame.orientation;
  if (cache.definitions === null) {
    cache.definitions = indexIsosurfaces(options);
  }
  const definition = cache.definitions.get(name);
  if (definition === undefined) {
    fail('ISO-E005', `Unknown isosurface "${name}"`, commandIndex);
  }

  let mesh = cache.meshes.get(name);
  if (mesh === undefined) {
    const field = definitionField(definition);
    if (!field.ok) {
      const diagnostic = field.diagnostics[0] ?? {
        code: 'ISO-E001',
        message: 'Invalid isosurface definition',
      };
      fail(diagnostic.code, diagnostic.message, commandIndex);
    }
    const extracted = marchingCubes(field.value, 0);
    if (!extracted.ok) {
      const diagnostic = extracted.diagnostics[0] ?? {
        code: 'ISO-E004',
        message: 'Isosurface extraction failed',
      };
      fail(diagnostic.code, diagnostic.message, commandIndex);
    }
    mesh = extracted.value;
    cache.meshes.set(name, mesh);
  }

  if (frame.scale === 0) return;

  for (let index = 0; index < mesh.positions.length; index += 9) {
    const local: Vec3[] = [
      [
        mesh.positions[index] as number,
        mesh.positions[index + 1] as number,
        mesh.positions[index + 2] as number,
      ],
      [
        mesh.positions[index + 3] as number,
        mesh.positions[index + 4] as number,
        mesh.positions[index + 5] as number,
      ],
      [
        mesh.positions[index + 6] as number,
        mesh.positions[index + 7] as number,
        mesh.positions[index + 8] as number,
      ],
    ];
    const localNormals: Vec3[] = [
      [
        mesh.normals[index] as number,
        mesh.normals[index + 1] as number,
        mesh.normals[index + 2] as number,
      ],
      [
        mesh.normals[index + 3] as number,
        mesh.normals[index + 4] as number,
        mesh.normals[index + 5] as number,
      ],
      [
        mesh.normals[index + 6] as number,
        mesh.normals[index + 7] as number,
        mesh.normals[index + 8] as number,
      ],
    ];
    const positions: Vec3[] = [];
    const normals: Vec3[] = [];
    for (let vertex = 0; vertex < 3; vertex++) {
      const scaled = multiplyVec3(local[vertex] as Vec3, frame.scale);
      const rotated = rotateVector(orientation, scaled);
      positions.push([
        frame.position[0] + rotated[0],
        frame.position[1] + rotated[1],
        frame.position[2] + rotated[2],
      ]);
      normals.push(
        transformNormal(orientation, localNormals[vertex] as Vec3, frame.scale, commandIndex),
      );
    }

    let [p0, p1, p2] = positions as [Vec3, Vec3, Vec3];
    let [n0, n1, n2] = normals as [Vec3, Vec3, Vec3];
    if (frame.scale < 0) {
      [p1, p2] = [p2, p1];
      [n1, n2] = [n2, n1];
    }
    builder.emit(p0, n0, frame.color, frame.weight, frame.bone, commandIndex, frame.material);
    builder.emit(p1, n1, frame.color, frame.weight, frame.bone, commandIndex, frame.material);
    builder.emit(p2, n2, frame.color, frame.weight, frame.bone, commandIndex, frame.material);
  }
}

function indexIsosurfaces(options: GeometryOptions | undefined): Map<string, IsosurfaceDef> {
  const definitions = new Map<string, IsosurfaceDef>();
  if (options === undefined) return definitions;
  if (typeof options !== 'object' || options === null || Array.isArray(options)) {
    fail('GEO-E001', 'GeometryOptions must be an object');
  }
  const list = (options as { isosurfaces?: unknown }).isosurfaces;
  if (list === undefined) return definitions;
  if (!Array.isArray(list)) {
    fail('GEO-E001', 'GeometryOptions.isosurfaces must be an array');
  }
  for (const entry of list) {
    if (typeof entry !== 'object' || entry === null) continue;
    const name = (entry as { name?: unknown }).name;
    if (typeof name !== 'string') continue;
    definitions.set(name, entry as IsosurfaceDef);
  }
  return definitions;
}

function transformNormal(
  orientation: Quat,
  normal: Vec3,
  scale: number,
  commandIndex: number,
): Vec3 {
  if (normal[0] === 0 && normal[1] === 0 && normal[2] === 0) return [0, 0, 0];
  const rotated = rotateVector(orientation, [
    normal[0] / scale,
    normal[1] / scale,
    normal[2] / scale,
  ]);
  const normalized = normalize(rotated, EPSILON);
  if (normalized === null) {
    fail('GEO-E003', 'Degenerate isosurface normal', commandIndex);
  }
  return normalized;
}

function multiplyVec3(v: Vec3, scale: number): Vec3 {
  return [v[0] * scale, v[1] * scale, v[2] * scale];
}

function emitVertex(builder: Builder, frame: BuildFrame, index: number): void {
  const orientation = frame.orientation;
  const normal = normalize(rotateVector(orientation, [0, 0, 1]), EPSILON);
  if (normal === null) {
    fail('GEO-E003', 'Degenerate vertex normal', index);
  }
  builder.emit(
    frame.position,
    normal,
    frame.color,
    frame.weight,
    frame.bone,
    index,
    frame.material,
  );
}

type SegmentMode = 'straight' | 'blend';

// Private to one build. The input command stream is never mutated.
interface BuildProfile extends LineProfile {
  preparedCaps?: ReturnType<typeof polygonCaps>;
}

function readLineProfile(value: unknown, label = 'lineProfile'): BuildProfile | null {
  if (value === undefined) return null;
  const profile = asRecord(value, label);
  const points = asArray(profile.points, `${label}.points`).map((point, index) =>
    readLineProfilePoint(point, index, label),
  );
  const closed = asBooleanValue(profile.closed, `${label}.closed`);
  const cap = asBooleanValue(profile.cap, `${label}.cap`);
  if (
    profile.polygonStarts !== undefined &&
    (profile.bevel !== undefined || profile.contours === undefined)
  )
    fail('GEO-E005', 'Invalid polygon groups');
  let bevel: LineProfile['bevel'];
  if (profile.bevel !== undefined) {
    const b = asRecord(profile.bevel, label);
    for (const key of ['width', 'depth', 'segments'])
      if (typeof b[key] !== 'number' || !Number.isFinite(b[key]))
        fail('GEO-E005', 'Invalid bevel metadata');
    if (
      (b.width as number) <= 0 ||
      (b.depth as number) <= 0 ||
      !Number.isInteger(b.segments) ||
      (b.segments as number) < 1 ||
      (b.segments as number) > 32
    )
      fail('GEO-E005', 'Invalid bevel dimensions');
    if (b.edgecollapse !== undefined && typeof b.edgecollapse !== 'boolean')
      fail('GEO-E005', 'Invalid bevel edgecollapse flag');
    if (b.permissive !== undefined && typeof b.permissive !== 'boolean')
      fail('GEO-E005', 'Invalid bevel permissive flag');
    if (
      b.miterlimit !== undefined &&
      (typeof b.miterlimit !== 'number' || !Number.isFinite(b.miterlimit) || b.miterlimit < 1)
    )
      fail('GEO-E005', 'Invalid miterlimit');
    bevel = {
      ...(b.miterlimit === undefined ? {} : { miterlimit: b.miterlimit as number }),
      width: b.width as number,
      depth: b.depth as number,
      segments: b.segments as number,
      ...(b.permissive === undefined ? {} : { permissive: b.permissive as boolean }),
      ...(b.edgecollapse === undefined ? {} : { edgecollapse: b.edgecollapse as boolean }),
    };
    if (profile.contours === undefined) return { points, closed, cap, bevel };
  }
  if (profile.contours !== undefined) {
    if (points.length || closed) fail('GEO-E005', 'Invalid compound profile representation');
    const contours = asArray(profile.contours, `${label}.contours`).map((entry, i) => {
      const c = asRecord(entry, `${label}.contours[${i}]`);
      return {
        points: asArray(c.points, label).map((p, j) => readLineProfilePoint(p, j, label)),
        closed: asBooleanValue(c.closed, label),
      };
    });
    if (profile.polygonStarts !== undefined) {
      if (!validPolygonStarts(profile.polygonStarts, contours, cap))
        fail('GEO-E005', 'Invalid polygon groups');
      return { points, closed, cap, contours, polygonStarts: profile.polygonStarts };
    }
    if (cap && (!contours.length || contours.some((c) => !c.closed || c.points.length < 3)))
      fail('GEO-E005', 'Compound CAP requires closed contours');
    if (contours.some((c) => c.closed)) {
      try {
        const prepared = compoundProfile(contours);
        // Reversing or reordering rings can change the normalized cap order.
        // In that case prepare from the normalized input once at first use.
        const reusable =
          cap &&
          !bevel &&
          prepared.contours.length === contours.length &&
          prepared.contours.every((c, i) => c.points === contours[i]?.points);
        return {
          points,
          closed,
          cap,
          contours: prepared.contours,
          ...(reusable ? { preparedCaps: prepared } : {}),
          ...(bevel ? { bevel } : {}),
        };
      } catch (error) {
        fail('GEO-E005', error instanceof Error ? error.message : 'Invalid compound profile');
      }
    }
    return { points, closed, cap, contours, ...(bevel ? { bevel } : {}) };
  }
  if (cap && !closed) fail('GEO-E005', 'CAP requires a closed line profile');
  return { points, closed, cap };
}

function readLineProfiles(value: unknown): Map<string, BuildProfile> {
  const profiles = new Map<string, BuildProfile>();
  if (value === undefined) return profiles;
  const record = asRecord(value, 'lineProfiles');
  for (const [name, entry] of Object.entries(record)) {
    if (name.length === 0) fail('GEO-E005', 'Line profile names must be non-empty');
    const profile = readLineProfile(entry, `lineProfiles.${name}`);
    if (profile !== null) profiles.set(name, profile);
  }
  return profiles;
}

function readLineProfilePoint(value: unknown, index: number, label: string): LineProfilePoint {
  const point = asRecord(value, `${label}.points[${index}]`);
  return {
    position: readProfileTuple(point.position, 3, index, 'position', label) as unknown as Vec3,
    normal: readProfileTuple(point.normal, 3, index, 'normal', label) as unknown as Vec3,
    color: readProfileTuple(point.color, 4, index, 'color', label) as unknown as Vec4,
    weight: readProfileTuple(point.weight, 4, index, 'weight', label) as unknown as Vec4,
  };
}

function readProfileTuple(
  value: unknown,
  size: number,
  index: number,
  field: string,
  label: string,
): readonly number[] {
  if (!Array.isArray(value) || value.length !== size) {
    fail('GEO-E005', `${label}.${field} must have ${size} numbers`, index);
  }
  const result = value.map((entry) => {
    if (typeof entry !== 'number' || !Number.isFinite(entry)) {
      fail('GEO-E005', `${label}.${field} must be finite`, index);
    }
    return entry;
  });
  return result;
}

function asBooleanValue(value: unknown, what: string): boolean {
  if (typeof value !== 'boolean') fail('GEO-E001', `${what} must be a boolean`);
  return value;
}

function readPath(value: unknown, index: number): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    fail('GEO-E006', 'segment.path must be a non-negative integer', index);
  }
  return value;
}

function readProfileName(value: unknown, index: number): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length === 0) {
    fail('GEO-E005', 'segment.profile must be a non-empty string', index);
  }
  return value;
}

function hasProfileSelector(commands: readonly unknown[]): boolean {
  for (let index = 0; index < commands.length; index++) {
    const record = asRecord(commands[index], `commands[${index}]`);
    if (record.kind === 'segment' && record.profile !== undefined) return true;
  }
  return false;
}

function readSegmentName(record: Record<string, unknown>, index: number): string | undefined {
  const value = record.command;
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    fail('GEO-E001', 'segment.command must be a string', index);
  }
  const name = value.toUpperCase();
  if (name === 'BLENDTO' || STRAIGHT_COMMANDS.has(name)) return name;
  fail('GEO-E002', `Unknown segment command "${value}"`, index);
}

function collectPathInfo(
  commands: readonly unknown[],
  defaultProfile: BuildProfile | null,
  profiles: Map<string, BuildProfile>,
): PathMap {
  const paths: PathMap = new Map();
  let last = -1;
  const seen = new Set<number>();
  let missingPath = false;

  commands.forEach((value, index) => {
    const record = asRecord(value, `commands[${index}]`);
    if (record.kind !== 'segment') return;
    const path = readPath(record.path, index);
    const selector = readProfileName(record.profile, index);
    if (selector !== undefined && !profiles.has(selector)) {
      fail('GEO-E005', `Unknown line profile "${selector}"`, index);
    }
    const name = readSegmentName(record, index);
    if (name !== undefined && name !== 'LINETO' && name !== 'ALINETO' && selector !== undefined) {
      fail('GEO-E005', 'Line profile selectors are only valid on LINETO and ALINETO', index);
    }
    const profile = selector === undefined ? defaultProfile : (profiles.get(selector) ?? null);
    const profileKey = selector ?? (profile === null ? undefined : null);
    const profiled = (name === 'LINETO' || name === 'ALINETO') && profile !== null;
    if (path === undefined) {
      if (profiled && profile.cap) missingPath = true;
      return;
    }
    if (path < last || (seen.has(path) && path !== last)) {
      fail('GEO-E006', 'segment paths must be monotonic and may not reappear', index);
    }
    const existing = paths.get(path);
    if (existing === undefined) {
      paths.set(path, {
        first: index,
        last: index,
        profiled,
        profileKey: profiled ? profileKey : undefined,
        mixed: false,
      });
      seen.add(path);
    } else {
      existing.last = index;
      existing.profiled = existing.profiled && profiled;
      if (profiled) {
        if (existing.profileKey === undefined) {
          existing.profileKey = profileKey;
        } else if (existing.profileKey !== profileKey) {
          existing.mixed = true;
        }
      }
    }
    last = path;
  });

  if (missingPath) {
    fail('GEO-E006', 'CAP requires explicit segment path ids');
  }
  return paths;
}

function readSegmentMode(name: string | undefined): SegmentMode {
  return name === 'BLENDTO' ? 'blend' : 'straight';
}

function emitSegment(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  commandName: string | undefined,
  path: number | undefined,
  profileName: string | undefined,
  defaultProfile: BuildProfile | null,
  profiles: Map<string, BuildProfile>,
  paths: PathMap | null,
  index: number,
  placement?: SweepPlacement,
): void {
  const mode = readSegmentMode(commandName);
  const delta = subtract(to.position, from.position);
  const distance = length(delta);
  if (!Number.isFinite(distance)) {
    fail('GEO-E003', 'Non-finite segment coordinate', index);
  }
  if (distance <= ZERO_LENGTH_EPSILON) {
    const candidate = profileName === undefined ? defaultProfile : profiles.get(profileName);
    if (candidate?.bevel) fail('GEO-E005', 'Zero-length bevel extrusion', index);
    return;
  }

  const canProfile = commandName === 'LINETO' || commandName === 'ALINETO';
  if (
    !canProfile &&
    (profileName === undefined ? defaultProfile : profiles.get(profileName))?.bevel
  )
    fail('GEO-E005', 'BEVEL requires LINETO/ALINETO', index);
  if (profileName !== undefined && !canProfile) {
    fail('GEO-E005', 'Line profile selectors are only valid on LINETO and ALINETO', index);
  }
  const profile = profileName === undefined ? defaultProfile : (profiles.get(profileName) ?? null);
  if (profileName !== undefined && profile === null) {
    fail('GEO-E005', `Unknown line profile "${profileName}"`, index);
  }
  if (profile !== null && canProfile) {
    emitProfileSegment(builder, from, to, profile, paths, path, index, placement);
    return;
  }

  const direction = normalize(delta, EPSILON);
  if (direction === null) {
    fail('GEO-E003', 'Degenerate segment direction', index);
  }
  const orientation = from.orientation;

  let side = normalize(cross(rotateVector(orientation, [0, 0, 1]), direction), EPSILON);
  if (side === null) {
    side = normalize(cross(rotateVector(orientation, [1, 0, 0]), direction), EPSILON);
  }
  if (side === null) {
    fail('GEO-E003', 'Degenerate segment side vector', index);
  }
  const normal = normalize(cross(direction, side), EPSILON);
  if (normal === null) {
    fail('GEO-E003', 'Degenerate segment normal', index);
  }

  if (mode === 'blend') {
    emitBlend(builder, from, to, side, normal, index);
    return;
  }
  emitQuad(builder, from, to, side, normal, index);
}

interface ProfileVertex {
  readonly material?: MaterialPatch;
  readonly position: Vec3;
  readonly normal: Vec3;
  readonly color: Vec4;
  readonly weight: Vec4;
  readonly bone: number;
}

interface SweepPlacement {
  readonly template: SweepTemplate;
  readonly end: number;
  previous?: { index: number; frame: BuildFrame; vertices: ProfileVertex[] };
}

function sameRing(a: BuildFrame, b: BuildFrame): boolean {
  return (
    a.bone === b.bone &&
    Object.is(a.scale, b.scale) &&
    a.position.every((v, i) => Object.is(v, b.position[i])) &&
    a.orientation.every((v, i) => Object.is(v, b.orientation[i])) &&
    a.color.every((v, i) => Object.is(v, b.color[i])) &&
    a.weight.every((v, i) => Object.is(v, b.weight[i])) &&
    (a.material === b.material || JSON.stringify(a.material) === JSON.stringify(b.material))
  );
}

function emitProfileSegment(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  profile: BuildProfile,
  paths: PathMap | null,
  path: number | undefined,
  index: number,
  placement?: SweepPlacement,
): void {
  if (profile.bevel) {
    if (
      profile.bevel.edgecollapse &&
      (profile.bevel.permissive || profile.bevel.miterlimit !== undefined)
    )
      fail('GEO-E005', 'edgecollapse cannot combine with permissive or miterlimit', index);
    if (profile.bevel.miterlimit !== undefined && !profile.bevel.permissive)
      fail('GEO-E005', 'miterlimit requires permissive true', index);
    const info = path === undefined ? undefined : paths?.get(path);
    const qFrom = from.orientation;
    const qTo = to.orientation;
    const axis = rotateVector(qFrom, [0, 0, 1]);
    const delta = subtract(to.position, from.position);
    const distance = length(delta);
    if (
      !info ||
      info.mixed ||
      info.first !== info.last ||
      !info.profiled ||
      from.scale <= 0 ||
      from.scale !== to.scale ||
      Math.abs(qFrom.reduce((sum, v, i) => sum + v * (qTo[i] ?? 0), 0)) < 1 - 1e-10 ||
      dot(axis, delta) / distance < 1 - 1e-10 ||
      from.bone !== to.bone ||
      JSON.stringify(from.material) !== JSON.stringify(to.material) ||
      from.color.some((v, i) => v !== to.color[i]) ||
      from.weight.some((v, i) => v !== to.weight[i])
    )
      fail('GEO-E005', 'Unsupported bevel sweep', index);
    const stitch = (rings: ReturnType<typeof bevelRings>, eventPatch = false): void => {
      for (let k = 0; k < rings.length - 1; k++) {
        const lower = rings[k] as readonly LineProfilePoint[];
        const upper = rings[k + 1] as readonly LineProfilePoint[];
        for (let i = 0; i < lower.length; i++) {
          const j = (i + 1) % lower.length;
          const vertex = (p: LineProfilePoint) =>
            builder.profileVertex(
              from,
              !eventPatch && k === profile.bevel?.segments
                ? { ...p, normal: normalize([p.normal[0], p.normal[1], 0]) ?? [1, 0, 0] }
                : p,
              index,
            );
          const a = vertex(lower[i] as LineProfilePoint);
          const b = vertex(upper[i] as LineProfilePoint);
          const c = vertex(upper[j] as LineProfilePoint);
          const d = vertex(lower[j] as LineProfilePoint);
          const triangle = (a: ProfileVertex, b: ProfileVertex, c: ProfileVertex) => {
            // Match the final buffer representation when detecting event degeneracy.
            const rounded = (p: Vec3): Vec3 =>
              eventPatch ? [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])] : p;
            const origin = rounded(a.position);
            const ab = subtract(rounded(b.position), origin);
            const ac = subtract(rounded(c.position), origin);
            if (eventPatch && length(cross(ab, ac)) <= 1e-12 * Math.max(dot(ab, ab), dot(ac, ac)))
              return;
            emitProfileTriangle(builder, a, b, c, index);
          };
          triangle(a, b, c);
          triangle(a, c, d);
        }
      }
    };
    if (profile.contours || profile.bevel.permissive || profile.bevel.edgecollapse) {
      if (!profile.contours && (!profile.closed || !profile.cap))
        fail('GEO-E005', 'BEVEL requires closed capped contours');
      const compound = profile.contours
        ? profile
        : {
            ...profile,
            points: [],
            closed: false,
            contours: [{ points: profile.points, closed: true }],
          };
      let prepared: ReturnType<typeof compoundBevelRings> | ReturnType<typeof edgeCollapseBevel>;
      try {
        prepared = profile.bevel.edgecollapse
          ? edgeCollapseBevel(compound, distance / from.scale)
          : compoundBevelRings(compound, distance / from.scale);
      } catch (error) {
        fail('GEO-E005', error instanceof Error ? error.message : 'Invalid compound bevel', index);
      }
      const checkpoint = builder.bevelCheckpoint();
      if ('patches' in prepared) {
        for (const patch of prepared.patches) stitch(patch, true);
      } else for (const rings of prepared.contourRings) stitch(rings);
      const cap: ProfileCap = { normal: [0, 0, 1], triangles: prepared.caps.triangles };
      const top = prepared.caps.points.map((p) => ({
        ...p,
        position: [p.position[0], p.position[1], distance / from.scale] as Vec3,
      }));
      const direction = normalize(delta) ?? [0, 0, 1];
      const refinedCap = (points: readonly LineProfilePoint[]): ProfileCap => {
        if (!profile.bevel?.edgecollapse) return cap;
        try {
          return {
            ...cap,
            triangles: quantizedCapTriangles(
              points.map((p) => builder.profileVertex(from, p, index).position),
              cap.triangles,
            ),
          };
        } catch (error) {
          fail('GEO-E005', error instanceof Error ? error.message : 'Invalid quantized cap', index);
        }
      };
      emitProfileCap(
        builder,
        from,
        prepared.caps.points,
        refinedCap(prepared.caps.points),
        direction,
        true,
        index,
      );
      emitProfileCap(builder, from, top, refinedCap(top), direction, false, index);
      if (profile.bevel.edgecollapse) builder.validateBevelSince(checkpoint, index);
      return;
    }
    let rings: ReturnType<typeof bevelRings>;
    try {
      rings = bevelRings(profile, distance / from.scale);
    } catch (error) {
      fail('GEO-E005', error instanceof Error ? error.message : 'Invalid bevel', index);
    }
    stitch(rings);
    const bottom = rings[0] as readonly LineProfilePoint[];
    const top = rings[rings.length - 1] as readonly LineProfilePoint[];
    const direction = normalize(delta) ?? [0, 0, 1];
    emitProfileCap(
      builder,
      from,
      bottom,
      triangulateProfile(bottom, index),
      direction,
      true,
      index,
    );
    emitProfileCap(builder, from, top, triangulateProfile(top, index), direction, false, index);
    return;
  }
  if (profile.contours !== undefined) {
    for (const contour of profile.contours)
      emitProfileSegment(
        builder,
        from,
        to,
        {
          ...contour,
          points: contour.closed ? [...contour.points].reverse() : contour.points,
          cap: false,
        },
        paths,
        path,
        index,
      );
    if (!profile.cap || path === undefined || paths === null) return;
    const info = paths.get(path);
    if (!info || !info.profiled || info.mixed) return;
    const direction = normalize(subtract(to.position, from.position), EPSILON);
    if (!direction) return;
    let prepared: ReturnType<typeof polygonCaps>;
    try {
      profile.preparedCaps ??= profile.polygonStarts
        ? polygonCaps(profile.contours, profile.polygonStarts)
        : compoundProfile(profile.contours);
      prepared = profile.preparedCaps;
    } catch (error) {
      fail('GEO-E005', error instanceof Error ? error.message : 'Invalid compound caps');
    }
    const cap: ProfileCap = { normal: [0, 0, 1], triangles: prepared.triangles };
    if (info.first === index)
      emitProfileCap(builder, from, prepared.points, cap, direction, true, index);
    if (info.last === index)
      emitProfileCap(builder, to, prepared.points, cap, direction, false, index);
    return;
  }
  const points = profile.points;
  if (points.length < 2) return;
  const sweep = placement?.template.profile === profile ? placement : undefined;
  const prev = sweep?.previous;
  const fromPoints =
    prev && prev.index === index - 1 && sameRing(prev.frame, from)
      ? prev.vertices
      : points.map((point) => builder.profileVertex(from, point, index));
  const toPoints = points.map((point) => builder.profileVertex(to, point, index));
  if (sweep) sweep.previous = { index, frame: to, vertices: toPoints };
  const strips = sweep?.template.strips;
  const edges = strips?.length ?? (profile.closed ? points.length : points.length - 1);

  for (let edge = 0; edge < edges; edge++) {
    const strip = strips?.[edge];
    const next = strip ? strip[2] : (edge + 1) % points.length;
    const a = fromPoints[strip?.[0] ?? edge];
    const b = toPoints[strip?.[1] ?? edge];
    const c = toPoints[next];
    const d = fromPoints[strip?.[3] ?? next];
    if (a === undefined || b === undefined || c === undefined || d === undefined) continue;
    emitProfileTriangle(builder, a, b, c, index);
    emitProfileTriangle(builder, a, c, d, index);
  }

  if (!profile.cap || !profile.closed || path === undefined || paths === null) return;
  const info = paths.get(path);
  if (info === undefined || !info.profiled || info.mixed) return;
  const pathDirection = normalize(subtract(to.position, from.position), EPSILON);
  if (pathDirection === null) return;
  const cap = triangulateProfile(points, index);
  if (info.first === index) emitProfileCap(builder, from, points, cap, pathDirection, true, index);
  if (info.last === index) emitProfileCap(builder, to, points, cap, pathDirection, false, index);
}

function emitProfileTriangle(
  builder: Builder,
  a: ProfileVertex,
  b: ProfileVertex,
  c: ProfileVertex,
  index: number,
): void {
  const geometric = normalize(
    cross(subtract(b.position, a.position), subtract(c.position, a.position)),
    EPSILON,
  );
  const storedNormals: Vec3 = [
    a.normal[0] + b.normal[0] + c.normal[0],
    a.normal[1] + b.normal[1] + c.normal[1],
    a.normal[2] + b.normal[2] + c.normal[2],
  ];
  const second = geometric !== null && dot(geometric, storedNormals) < 0 ? c : b;
  const third = second === b ? c : b;
  builder.emit(a.position, a.normal, a.color, a.weight, a.bone, index, a.material);
  builder.emit(
    second.position,
    second.normal,
    second.color,
    second.weight,
    second.bone,
    index,
    second.material,
  );
  builder.emit(
    third.position,
    third.normal,
    third.color,
    third.weight,
    third.bone,
    index,
    third.material,
  );
}

function profileVertex(frame: BuildFrame, point: LineProfilePoint, index: number): ProfileVertex {
  const orientation = frame.orientation;
  const local = multiplyVec3(point.position, frame.scale);
  const rotated = rotateVector(orientation, local);
  const normal = normalize(rotateVector(orientation, point.normal), EPSILON);
  if (normal === null) {
    fail('GEO-E005', 'Line profile has a degenerate normal', index);
  }
  return {
    position: [
      frame.position[0] + rotated[0],
      frame.position[1] + rotated[1],
      frame.position[2] + rotated[2],
    ],
    normal,
    color: addVec4(frame.color, point.color),
    weight: addVec4(frame.weight, point.weight),
    bone: frame.bone,
    ...(frame.material === undefined ? {} : { material: frame.material }),
  };
}

interface ProfileCap {
  readonly triangles: readonly (readonly [number, number, number])[];
  readonly normal: Vec3;
}

function emitProfileCap(
  builder: Builder,
  frame: BuildFrame,
  points: readonly LineProfilePoint[],
  cap: ProfileCap,
  pathDirection: Vec3,
  start: boolean,
  index: number,
): void {
  if (points.length < 3) return;
  const orientation = frame.orientation;
  const worldNormal = normalize(rotateVector(orientation, cap.normal), EPSILON);
  if (worldNormal === null) {
    fail('GEO-E005', 'Line profile cap has a degenerate normal', index);
  }
  const directionSign = dot(worldNormal, pathDirection) < 0 ? -1 : 1;
  const normal: Vec3 = scaleVec3(worldNormal, start ? -directionSign : directionSign);
  const vertices = points.map((point) => builder.profileVertex(frame, point, index));

  for (const triangle of cap.triangles) {
    const a = vertices[triangle[0]];
    let b = vertices[triangle[1]];
    let c = vertices[triangle[2]];
    if (a === undefined || b === undefined || c === undefined) continue;
    const triangleNormal = normalize(
      cross(subtract(b.position, a.position), subtract(c.position, a.position)),
      EPSILON,
    );
    if (triangleNormal !== null && dot(triangleNormal, normal) < 0) {
      [b, c] = [c, b];
    }
    builder.emit(a.position, normal, a.color, a.weight, a.bone, index, a.material);
    builder.emit(b.position, normal, b.color, b.weight, b.bone, index, b.material);
    builder.emit(c.position, normal, c.color, c.weight, c.bone, index, c.material);
  }
}

function uniformCapAttributes(points: readonly LineProfilePoint[]): boolean {
  const first = points[0];
  return (
    first !== undefined &&
    points.every(
      (point) =>
        point.color.every((v, i) => v === first.color[i]) &&
        point.weight.every((v, i) => v === first.weight[i]),
    )
  );
}

function triangulateProfile(points: readonly LineProfilePoint[], index: number): ProfileCap {
  if (points.length < 3) return { triangles: [], normal: [0, 0, 1] };
  const positions = points.map((point) => point.position);
  const normal = polygonNormal(positions, index);
  checkPlanar(positions, normal, index);
  const projected = projectPolygon(positions, normal);
  if (projected.length < 3) return { triangles: [], normal };
  checkSimple(projected, index);
  const area = signedArea(projected);
  if (!Number.isFinite(area) || Math.abs(area) <= EPSILON) {
    fail('GEO-E005', 'Line profile cap polygon is degenerate', index);
  }
  const order =
    area < 0 ? [...Array(projected.length).keys()].reverse() : [...Array(projected.length).keys()];
  const triangles: Array<readonly [number, number, number]> = [];
  // Distribute diagonals on convex caps. A different layout can change
  // interpolation when the profile carries varying color or weight.
  const n = order.length;
  if (
    n >= 5 &&
    uniformCapAttributes(points) &&
    order.every((b, i) =>
      isConvex(projected, order[(i + n - 1) % n] as number, b, order[(i + 1) % n] as number),
    )
  ) {
    const xy: number[] = [];
    for (const [x, y] of projected) xy.push(x, y);
    const ids = tryTriangulateCap(xy, [], Math.abs(area));
    if (ids) {
      for (let i = 0; i < ids.length; i += 3) {
        triangles.push([ids[i] as number, ids[i + 1] as number, ids[i + 2] as number]);
      }
      return { triangles, normal };
    }
  }
  const polygon = order;
  while (polygon.length > 3) {
    let clipped = false;
    for (let i = 0; i < polygon.length; i++) {
      const prev = polygon[(i + polygon.length - 1) % polygon.length] as number;
      const curr = polygon[i] as number;
      const next = polygon[(i + 1) % polygon.length] as number;
      if (!isEar(projected, polygon, prev, curr, next)) continue;
      triangles.push([prev, curr, next]);
      polygon.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) {
      fail('GEO-E005', 'Line profile cap polygon is self-intersecting or degenerate', index);
    }
  }
  if (polygon.length === 3) {
    const [a, b, c] = polygon as [number, number, number];
    if (!isConvex(projected, a, b, c)) {
      fail('GEO-E005', 'Line profile cap polygon has invalid winding', index);
    }
    triangles.push([a, b, c]);
  }
  return { triangles, normal };
}

function polygonNormal(points: readonly Vec3[], index: number): Vec3 {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    x += (a[1] - b[1]) * (a[2] + b[2]);
    y += (a[2] - b[2]) * (a[0] + b[0]);
    z += (a[0] - b[0]) * (a[1] + b[1]);
  }
  const normal = normalize([x, y, z], EPSILON);
  if (normal === null) {
    fail('GEO-E005', 'Line profile cap polygon has no normal', index);
  }
  return normal;
}

function checkPlanar(points: readonly Vec3[], normal: Vec3, index: number): void {
  const origin = points[0];
  if (origin === undefined) return;
  for (const point of points) {
    const offset = subtract(point, origin);
    if (Math.abs(dot(offset, normal)) > 1e-6) {
      fail('GEO-E005', 'Line profile cap polygon is not planar', index);
    }
  }
}

function projectPolygon(points: readonly Vec3[], normal: Vec3): Vec3[] {
  const ax = Math.abs(normal[0]);
  const ay = Math.abs(normal[1]);
  const az = Math.abs(normal[2]);
  return points.map((point) =>
    ax >= ay && ax >= az
      ? [point[1], point[2], 0]
      : ay >= ax && ay >= az
        ? [point[2], point[0], 0]
        : [point[0], point[1], 0],
  );
}

function checkSimple(points: readonly Vec3[], index: number): void {
  const count = points.length;
  for (let edge = 0; edge < count; edge++) {
    const a = points[edge];
    const b = points[(edge + 1) % count];
    if (a === undefined || b === undefined) continue;
    for (let other = edge + 1; other < count; other++) {
      if (other === (edge + 1) % count || (other + 1) % count === edge) continue;
      const c = points[other];
      const d = points[(other + 1) % count];
      if (c === undefined || d === undefined) continue;
      if (segmentsIntersect(a, b, c, d)) {
        fail('GEO-E005', 'Line profile cap polygon is self-intersecting', index);
      }
    }
  }
}

function segmentsIntersect(a: Vec3, b: Vec3, c: Vec3, d: Vec3): boolean {
  const abC = cross2(a, b, c);
  const abD = cross2(a, b, d);
  const cdA = cross2(c, d, a);
  const cdB = cross2(c, d, b);
  if (
    ((abC > EPSILON && abD < -EPSILON) || (abC < -EPSILON && abD > EPSILON)) &&
    ((cdA > EPSILON && cdB < -EPSILON) || (cdA < -EPSILON && cdB > EPSILON))
  ) {
    return true;
  }
  if (Math.abs(abC) <= EPSILON && onSegment(a, c, b)) return true;
  if (Math.abs(abD) <= EPSILON && onSegment(a, d, b)) return true;
  if (Math.abs(cdA) <= EPSILON && onSegment(c, a, d)) return true;
  if (Math.abs(cdB) <= EPSILON && onSegment(c, b, d)) return true;
  return false;
}

function cross2(a: Vec3, b: Vec3, c: Vec3): number {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

function onSegment(a: Vec3, point: Vec3, b: Vec3): boolean {
  return (
    point[0] >= Math.min(a[0], b[0]) - EPSILON &&
    point[0] <= Math.max(a[0], b[0]) + EPSILON &&
    point[1] >= Math.min(a[1], b[1]) - EPSILON &&
    point[1] <= Math.max(a[1], b[1]) + EPSILON
  );
}

function signedArea(points: readonly Vec3[]): number {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    if (a === undefined || b === undefined) continue;
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area / 2;
}

function isEar(
  points: readonly Vec3[],
  polygon: readonly number[],
  prev: number,
  curr: number,
  next: number,
): boolean {
  if (!isConvex(points, prev, curr, next)) return false;
  const a = points[prev];
  const b = points[curr];
  const c = points[next];
  if (a === undefined || b === undefined || c === undefined) return false;
  for (const index of polygon) {
    if (index === prev || index === curr || index === next) continue;
    const p = points[index];
    if (p !== undefined && pointInTriangle(p, a, b, c)) return false;
  }
  return true;
}

function isConvex(points: readonly Vec3[], a: number, b: number, c: number): boolean {
  const pa = points[a];
  const pb = points[b];
  const pc = points[c];
  if (pa === undefined || pb === undefined || pc === undefined) return false;
  return (pb[0] - pa[0]) * (pc[1] - pb[1]) - (pb[1] - pa[1]) * (pc[0] - pb[0]) > EPSILON;
}

function pointInTriangle(p: Vec3, a: Vec3, b: Vec3, c: Vec3): boolean {
  const cross1 = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
  const cross2 = (c[0] - b[0]) * (p[1] - b[1]) - (c[1] - b[1]) * (p[0] - b[0]);
  const cross3 = (a[0] - c[0]) * (p[1] - c[1]) - (a[1] - c[1]) * (p[0] - c[0]);
  return cross1 >= -EPSILON && cross2 >= -EPSILON && cross3 >= -EPSILON;
}

function addVec4(a: Vec4, b: Vec4): Vec4 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2], a[3] + b[3]];
}

function scaleVec3(v: Vec3, scale: number): Vec3 {
  return [v[0] * scale, v[1] * scale, v[2] * scale];
}

function emitQuad(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  side: Vec3,
  normal: Vec3,
  index: number,
): void {
  const fromHalfWidth = 0.5 * SEGMENT_WIDTH * from.scale;
  const toHalfWidth = 0.5 * SEGMENT_WIDTH * to.scale;
  const aMinus = addScaled(from.position, side, -fromHalfWidth);
  const aPlus = addScaled(from.position, side, fromHalfWidth);
  const bMinus = addScaled(to.position, side, -toHalfWidth);
  const bPlus = addScaled(to.position, side, toHalfWidth);

  builder.emit(aMinus, normal, from.color, from.weight, from.bone, index, from.material);
  builder.emit(bMinus, normal, to.color, to.weight, to.bone, index, to.material);
  builder.emit(bPlus, normal, to.color, to.weight, to.bone, index, to.material);

  builder.emit(aMinus, normal, from.color, from.weight, from.bone, index, from.material);
  builder.emit(bPlus, normal, to.color, to.weight, to.bone, index, to.material);
  builder.emit(aPlus, normal, from.color, from.weight, from.bone, index, from.material);
}

function emitBlend(
  builder: Builder,
  from: BuildFrame,
  to: BuildFrame,
  side: Vec3,
  normal: Vec3,
  index: number,
): void {
  for (let step = 0; step < BLEND_STEPS; step++) {
    const start = blendFrame(from, to, step / BLEND_STEPS);
    const end = blendFrame(from, to, (step + 1) / BLEND_STEPS);
    emitQuad(builder, start, end, side, normal, index);
  }
}

function blendFrame(from: BuildFrame, to: BuildFrame, t: number): BuildFrame {
  const eased = smoothstep(t);
  return {
    position: lerpVec3(from.position, to.position, eased),
    orientation: from.orientation,
    scale: lerp(from.scale, to.scale, eased),
    color: lerpVec4(from.color, to.color, eased),
    weight: lerpVec4(from.weight, to.weight, eased),
    bone: eased < 0.5 ? from.bone : to.bone,
    ...((t < 1 ? from.material : to.material) === undefined
      ? {}
      : { material: (t < 1 ? from.material : to.material) as MaterialPatch }),
  };
}

function readFrame(value: unknown, index: number): BuildFrame {
  const frame = asRecord(value, `commands[${index}].frame`);
  const bone = frame.bone === undefined ? 0 : readBone(frame.bone, index);
  return {
    position: readVec3(frame.position, index, 'position'),
    orientation: readQuat(frame.orientation, index),
    scale: readNumber(frame.scale, index, 'scale'),
    color: readVec4(frame.color, index, 'color'),
    weight: readVec4(frame.weight, index, 'weight'),
    bone,
    ...(frame.material === undefined ? {} : { material: readMaterial(frame.material, index) }),
  };
}

function readMaterial(value: unknown, index: number): MaterialPatch {
  try {
    return validateMaterialPatch(value);
  } catch (error) {
    fail('MAT-E002', error instanceof Error ? error.message : 'Invalid material', index);
  }
}

function readBone(value: unknown, index: number): number {
  if (typeof value !== 'number') {
    fail('GEO-E001', 'Frame.bone must be a number', index);
  }
  if (!Number.isInteger(value) || value < 0 || value >= BONE_CAP) {
    fail('GEO-E004', `Bone index ${value} is outside [0, ${BONE_CAP})`, index);
  }
  return value;
}

function readNumber(value: unknown, index: number, field: string): number {
  if (typeof value !== 'number') {
    fail('GEO-E001', `Frame.${field} must be a number`, index);
  }
  if (!Number.isFinite(value)) {
    fail('GEO-E003', `Non-finite frame ${field}`, index);
  }
  return value;
}

function readVec3(value: unknown, index: number, field: string): Vec3 {
  const array = readTuple(value, 3, index, field);
  return [
    readNumber(array[0], index, field),
    readNumber(array[1], index, field),
    readNumber(array[2], index, field),
  ];
}

function readVec4(value: unknown, index: number, field: string): Vec4 {
  const array = readTuple(value, 4, index, field);
  return [
    readNumber(array[0], index, field),
    readNumber(array[1], index, field),
    readNumber(array[2], index, field),
    readNumber(array[3], index, field),
  ];
}

function readQuat(value: unknown, index: number): Quat {
  const orientation = normalizeQuat(readVec4(value, index, 'orientation'));
  if (!orientation) fail('GEO-E003', 'Invalid frame orientation', index);
  return orientation;
}

function readTuple(value: unknown, size: number, index: number, field: string): readonly unknown[] {
  if (!Array.isArray(value) || value.length !== size) {
    fail('GEO-E001', `Frame.${field} must be an array of ${size} numbers`, index);
  }
  return value;
}

function asArray(value: unknown, what: string): readonly unknown[] {
  if (!Array.isArray(value)) fail('GEO-E001', `${what} must be an array`);
  return value;
}

function asRecord(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    fail('GEO-E001', `${what} must be an object`);
  }
  return value as Record<string, unknown>;
}

export { joinGeometry } from './join.js';
