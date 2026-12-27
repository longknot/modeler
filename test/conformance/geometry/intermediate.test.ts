import { expect, it } from 'vitest';
import {
  type GeometryBuffers,
  buildGeometry,
  buildIntermediateGeometry,
} from '../../../src/geometry/index.js';
import { expandGeometry } from '../../../src/geometry/intermediate.js';
import type { CommandStream, Vec3 } from '../../../src/ir/index.js';
import { rotateVector } from '../../../src/math/quaternions.js';
import { cross, dot, subtract } from '../../../src/math/vectors.js';
import { scene } from '../animation/retained-helpers.js';
import { stream } from './linerule-helpers.js';

function capture(input: CommandStream) {
  const result = buildIntermediateGeometry(input);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.mesh;
}

function vertices(points: Vec3[], bones: number[] = []): CommandStream {
  return {
    irVersion: 1,
    commands: points.map((position, i) => ({
      kind: 'vertex',
      frame: {
        position,
        bone: bones[i] ?? 0,
        scale: 1,
        orientation: [0, 0, 0, 1],
        color: [i / 10, 0, 0, 1],
        weight: [0, i / 10, 0, 0],
      },
    })),
  };
}

function checkBuffers(input: CommandStream, actual: GeometryBuffers) {
  const expected = buildGeometry(input);
  if (!expected.ok) throw Error(JSON.stringify(expected.diagnostics));
  expect(actual).toEqual(expected.buffers);
  for (const key of [
    'positions',
    'normals',
    'weights',
    'colors',
    'bones',
    'materialIds',
  ] as const) {
    const wanted = expected.buffers[key];
    if (!wanted) continue;
    const received = actual[key];
    if (!received) throw Error(`missing ${key}`);
    expect(Buffer.compare(Buffer.from(received.buffer), Buffer.from(wanted.buffer)), key).toBe(0);
  }
}

it('[GEO-R083] distinguishes pre-conversion positions and bone slots', () => {
  const p: Vec3 = [1, 0, 0];
  const q: Vec3 = [1 + 2 ** -30, 0, 0];
  const input = vertices([p, q, p, [1, -0, 0], q, p], [0, 0, 1, 0, 0, 1]);
  const mesh = capture(input);
  expect(mesh.positions).toEqual([p, q, p]);
  expect(mesh.indices).toEqual([0, 1, 2, 0, 1, 2]);
  expect(mesh.sources.map((s) => s.commandIndex)).toEqual([0, 1, 2, 3, 4, 5]);
  expect(mesh.sources.every((s) => !s.profile)).toBe(true);
  checkBuffers(input, expandGeometry(mesh));
  expect(capture(input)).toEqual(mesh);
});

it('[GEO-R084] retains boundary, degenerate and non-manifold edge uses', () => {
  const a: Vec3 = [0, 0, 0];
  const b: Vec3 = [1, 0, 0];
  const c: Vec3 = [0, 1, 0];
  const mesh = capture(vertices([a, b, c, b, a, c, a, b, b]));
  expect(mesh.edges).toEqual([
    { a: 0, b: 1, corners: [0, 3, 6, 8] },
    { a: 1, b: 2, corners: [1, 5] },
    { a: 0, b: 2, corners: [2, 4] },
    { a: 1, b: 1, corners: [7] },
  ]);
  expect(capture(vertices([a, b, c])).edges.map((e) => e.corners)).toEqual([[0], [1], [2]]);
  const empty = capture(vertices([]));
  expect(empty).toMatchObject({ positions: [], indices: [], sources: [], edges: [] });
  checkBuffers(vertices([]), expandGeometry(empty));
});

const square = `rule SECTION {
  VERTEX {x -3 y -3} VERTEX {x -3 y 3 u 1}
  VERTEX {x 3 y 3 u 1 v 1} VERTEX {x 3 y -3 v 1}
  CLOSE CAP
}`;

// For each triangle measure how far the least populated side extends.
// An exactly convex face has all other positions in one closed half-space.
function deviation(points: readonly Vec3[], indices: readonly number[]) {
  let worst = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.slice(i, i + 3).map((id) => points[id]) as [Vec3, Vec3, Vec3];
    const n = cross(subtract(b, a), subtract(c, a));
    const heights = points.map((p) => dot(n, subtract(p, a)) / Math.hypot(...n));
    worst = Math.max(worst, Math.min(Math.max(...heights), -Math.min(...heights)));
  }
  return worst;
}

it('[GEO-R085] recovers placements and measures tilted block precision', () => {
  const input = stream(`startshape MAIN
rule MAIN { BLOCK {rx 27 ry 31} }
rule BLOCK { MOVETO {z -2} LINETO(SECTION) {z 4} }
${square}`);
  const mesh = capture(input);
  expect(mesh.positions).toHaveLength(8);
  expect(mesh.indices).toHaveLength(36);
  expect(mesh.edges).toHaveLength(18);
  expect(mesh.edges.every((e) => e.corners.length === 2)).toBe(true);
  for (const [i, id] of mesh.indices.entries()) {
    const src = mesh.sources[i];
    if (!src?.profile) throw Error('Missing profile placement');
    const { local, translation, orientation, scale } = src.profile;
    expect(local.map(Math.abs)).toEqual([3, 3, 0]);
    expect(Math.hypot(...orientation)).toBeCloseTo(1, 14);
    const v = rotateVector(orientation, [local[0] * scale, local[1] * scale, local[2] * scale]);
    expect(v.map((x, k) => x + (translation[k] as number))).toEqual(mesh.positions[id]);
  }
  const rounded = mesh.positions.map(
    ([x, y, z]): Vec3 => [Math.fround(x), Math.fround(y), Math.fround(z)],
  );
  expect(deviation(mesh.positions, mesh.indices)).toBeLessThan(1e-13);
  expect(deviation(rounded, mesh.indices)).toBeGreaterThan(1e-7);
  checkBuffers(input, expandGeometry(mesh));
});

it('[GEO-R085] keeps the current command on a shared ring', () => {
  const text = `startshape BLADE
rule BLADE shared { MOVETO {} LINETO(EDGE) {z 2} LINETO(EDGE) {z 3} }
rule EDGE { VERTEX {x -1} VERTEX {x 1} }`;
  const input = stream(text);
  const rule = scene(text).rules.find((r) => r.name === 'BLADE');
  if (!rule) throw Error('missing blade');
  const result = buildIntermediateGeometry(input, undefined, new Map([[0, rule]]));
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  expect(result.mesh.sources.map((s) => s.commandIndex)).toEqual([
    0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1,
  ]);
  expect(result.mesh.sources.slice(6).some((s) => s.profile?.translation[2] === 2)).toBe(true);
  checkBuffers(input, expandGeometry(result.mesh));
});

it('[GEO-R086] expands seams and primitive metadata without changing buffers', () => {
  const input = stream(`startshape BODY
rule BODY {
 MATERIAL { basecolor .06 .24 .55 glossiness .54 metallicity .25 }
 MOVETO {z -2}
 LINETO(SECTION) {z 2 MATERIAL {basecolor .06 .72 .58 glossiness .68}}
 LINETO(SECTION) {z 2}
 BALL {x 12}
}
${square}`);
  const mesh = capture(input);
  expect(new Set(mesh.indices.slice(0, 60)).size).toBe(12);
  const buffers = expandGeometry(mesh);
  expect(buffers.materials).toHaveLength(2);
  expect(buffers.primitives?.[0]?.firstTriangle).toBe(20);
  checkBuffers(input, buffers);
});

it('[GEO-R087] preserves failures and diagnoses incomplete triangles', () => {
  const incomplete = vertices([[0, 0, 0]]);
  expect(buildGeometry(incomplete).ok).toBe(true);
  expect(buildIntermediateGeometry(incomplete)).toMatchObject({
    ok: false,
    mesh: null,
    diagnostics: [{ code: 'GEO-E007' }],
  });
  for (const input of [
    vertices([[Number.POSITIVE_INFINITY, 0, 0]]),
    vertices([[1e40, 0, 0]]),
    stream('startshape S\nrule S { MATERIAL { metallicity .4 } VERTEX {} }'),
  ]) {
    const ordinary = buildGeometry(input);
    expect(ordinary.ok).toBe(false);
    expect(buildIntermediateGeometry(input)).toEqual({
      ok: false,
      mesh: null,
      diagnostics: ordinary.diagnostics,
    });
  }
});
