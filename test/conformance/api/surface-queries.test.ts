import { expect, it } from 'vitest';
import {
  type GeometryBuffers,
  type ScreenRay,
  type SurfaceHit,
  type Vec3,
  compileGeometry,
  createModeler,
  createSurfaceIndex,
} from '../../../src/index.js';
import { expectModelerError, fakeBackend } from './helpers.js';

function mesh(...points: Vec3[]): GeometryBuffers {
  return {
    positions: Float32Array.from(points.flatMap((p) => [...p, 1])),
    normals: new Float32Array(points.length * 3),
    colors: new Float32Array(points.length * 4),
    weights: new Float32Array(points.length * 4),
    bones: new Uint16Array(points.length),
  };
}
const deck = (z: number): Vec3[] => [
  [0, 0, z],
  [4, 0, z],
  [0, 4, z],
];
const ray: ScreenRay = { origin: [1, 1, 5], direction: [0, 0, -2] };

it('[API-R071] isolates camera and headless snapshots', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  view.resize(400, 200);
  expect(
    view.compile(`startshape S
param live float Z = 2 [-5,5]
rule S { FACE {z $Z} }
rule FACE { VERTEX {} VERTEX {x 4} VERTEX {y 4} }`).ok,
  ).toBe(true);
  view.setCamera({ position: [1, 1, 5], target: [1, 1, 0] });
  const center = view.screenRay(200, 100);
  const surface = createSurfaceIndex(view.getGeometry());
  view.setLiveParams({ Z: 0 });
  expect(createSurfaceIndex(view.getGeometry()).raycast(center)?.distance).toBeCloseTo(5);
  view.dispose();
  expect(surface.raycast(center)?.distance).toBeCloseTo(3);
  const result = compileGeometry(
    `startshape S
rule S {
 MATERIAL {displacement "H" midpoint 0 amplitude 1 subdivision 1}
 VERTEX {v 1} VERTEX {z 4} VERTEX {x 4 u 1 v 1}
}`,
    { heightMaps: { H: { width: 2, height: 2, data: Float32Array.of(0, 4, 0, 4) } } },
  );
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  const index = createSurfaceIndex(result.geometry);
  result.geometry.positions.fill(0);
  expect(index.raycast({ origin: [1, 5, 1], direction: [0, -1, 0] })?.position).toEqual([1, 1, 1]);
  expect(index.closestPoint([0, 2, 1])?.distance).toBeCloseTo(Math.SQRT2);
});

it('[API-R072] casts bounded two-sided rays in world units', () => {
  const s = createSurfaceIndex(mesh(...deck(0), ...deck(2)));
  for (const z of [-2, -Number.MIN_VALUE, -Number.MAX_VALUE]) {
    expect(
      s.raycast({ ...ray, direction: [0, 0, z] }, { minDistance: 3, maxDistance: 3 }),
    ).toMatchObject({
      triangleIndex: 1,
      distance: 3,
      position: [1, 1, 2],
      frontFacing: true,
    });
  }
  expect(s.raycast(ray, { minDistance: 3.1 })?.distance).toBe(5);
  expect(s.raycast(ray, { maxDistance: 2.99 })).toBeNull();
  expect(s.raycast({ ...ray, origin: [1, 1, -1] })).toBeNull();
  expect(s.raycast({ origin: [1, 1, -1], direction: [0, 0, 1] })).toMatchObject({
    frontFacing: false,
    geometricNormal: [0, 0, 1],
  });
  expect(s.raycast({ origin: [1, 1, 2], direction: [1, 0, 0] })).toBeNull();
  expect(s.raycast({ ...ray, origin: [0, 4, 2] }, { maxDistance: 0 })?.distance).toBe(0);
  expect(s.raycast({ ...ray, origin: [2, 2, 5] })?.distance).toBe(3);
  expect(s.raycast({ ...ray, origin: [3, 3, 5] })).toBeNull();
  const edge = createSurfaceIndex(mesh(...deck(0)));
  expect(edge.raycast({ origin: [-15, 1, 22], direction: [15, 0, -22] })?.position).toEqual([
    0, 1, 0,
  ]);
  expect(s.raycast({ origin: [0, 1, 1e-14], direction: [1, 0, -1e-14] })?.distance).toBeCloseTo(1);
});

it('[API-R072] distinguishes coplanar rays from zero-distance hits on tilted faces', () => {
  const s = createSurfaceIndex(mesh([0, 0, 0], [3, 0, 6], [0, 3, 3]));
  const origin: Vec3 = [1, 1, 3];
  expect(s.raycast({ origin, direction: [2, 1, 5] })).toBeNull();
  expect(s.raycast({ origin, direction: [3, 2, 1] }, { maxDistance: 0 })?.distance).toBe(0);
  expect(s.raycast({ origin, direction: [3, 2, 1] }, { minDistance: 1e-20 })).toBeNull();
});

it('[API-R073] finds nearest face, edge and corner', () => {
  const s = createSurfaceIndex(mesh(...deck(0)));
  expect(s.closestPoint([1, 1, 3], { maxDistance: 3 })).toMatchObject({
    position: [1, 1, 0],
    distance: 3,
    barycentric: [0.5, 0.25, 0.25],
  });
  expect(s.closestPoint([3, 3, 0])).toMatchObject({
    position: [2, 2, 0],
    distance: Math.SQRT2,
    barycentric: [0, 0.5, 0.5],
  });
  expect(s.closestPoint([-1, -1, 0])?.position).toEqual([0, 0, 0]);
  expect(s.closestPoint([5, -1, 0])?.position).toEqual([4, 0, 0]);
  expect(s.closestPoint([-1, 5, 0])?.position).toEqual([0, 4, 0]);
  expect(s.closestPoint([1, 1, 0], { maxDistance: 0 })?.distance).toBe(0);
  expect(s.closestPoint([1, 1, -3], { maxDistance: 2.99 })).toBeNull();
  const raised = createSurfaceIndex(mesh([0, 0, 10], [6, 0, 10], [0, 6, 10]));
  expect(raised.closestPoint([1, 1, 11], { maxDistance: 1 })).toMatchObject({
    position: [1, 1, 10],
    distance: 1,
  });
  const ball = compileGeometry('startshape S\nrule S { BALL {} }');
  if (!ball.ok) throw Error('BALL');
  const inside = createSurfaceIndex(ball.geometry).closestPoint([0, 0, 0]);
  expect(inside?.distance).toBeGreaterThan(0);
  expect(inside?.distance).toBeLessThan(Math.hypot(...ball.geometry.positions.slice(0, 3)));
});

it('[API-R074] preserves winding and original IDs across BVH leaves', () => {
  const zero: Vec3 = [0, 0, 0];
  const s = createSurfaceIndex(
    mesh(
      zero,
      zero,
      zero,
      [4, 4, 0],
      [4, 0, 0],
      [0, 4, 0],
      ...deck(0),
      ...Array.from({ length: 10 }, (_, i): Vec3[] => [
        [i - 5, 0, -8],
        [i - 4, 0, -8],
        [i - 5, 1, -8],
      ]).flat(),
    ),
  );
  const point: Vec3 = [2, 2, 1];
  for (const query of [() => s.raycast({ ...ray, origin: point }), () => s.closestPoint(point)]) {
    const hit = query();
    if (!hit) throw Error('edge miss');
    expect(hit.triangleIndex).toBe(1);
    expect(hit.geometricNormal[2]).toBe(-1);
    expect(hit.barycentric.map(Math.abs)).toEqual([0, 0.5, 0.5]);
    for (const v of [hit.position, hit.geometricNormal, hit.barycentric]) Reflect.set(v, 0, 99);
    expect(query()?.position).toEqual([2, 2, 0]);
    expect(query()?.geometricNormal[0]).toBeCloseTo(0);
    expect(query()?.barycentric[0]).toBeCloseTo(0);
  }
  // The left leaf is visited first, but the right leaf owns triangle zero.
  const halves = createSurfaceIndex(
    mesh(
      ...deck(0),
      zero,
      [-4, 0, 0],
      [0, 4, 0],
      ...[-20, -10, 10, 20].flatMap((x): Vec3[] => [
        [x, 0, 0],
        [x + 1, 0, 0],
        [x, 1, 0],
      ]),
    ),
  );
  expect(halves.raycast({ ...ray, origin: [0, 1, 1] })?.triangleIndex).toBe(0);
  expect(halves.closestPoint([0, 1, 1])?.triangleIndex).toBe(0);
  const tiny = createSurfaceIndex(mesh(zero, [1e-30, 0, 0], [0, 1e-30, 0]));
  expect(tiny.raycast({ ...ray, origin: [0, 0, 1] })?.distance).toBe(1);
  expect(tiny.closestPoint([0, 0, 1])?.distance).toBe(1);
  const line = createSurfaceIndex(mesh(zero, [1, 1, 1], [2, 2, 2]));
  expect(line.closestPoint(zero)).toBeNull();
  expect(line.raycast(ray)).toBeNull();
});

it('[API-R072] [API-R073] matches a scan of individual tilted triangles', () => {
  const triangles = Array.from({ length: 41 }, (_, i): Vec3[] => {
    const x = ((i * 17) % 11) - 5;
    const y = ((i * 31) % 13) - 6;
    const z = ((i * 7) % 9) - 4;
    return [
      [x, y, z],
      [x + 2, y + 1, z - 1],
      [x - 1, y + 3, z + 1],
    ];
  });
  const scene = createSurfaceIndex(mesh(...triangles.flat()));
  const faces = triangles.map((t) => createSurfaceIndex(mesh(...t)));
  for (let i = 0; i < 60; i++) {
    const origin: Vec3 = [(i % 9) - 4.1, ((i * 5) % 11) - 5.3, ((i * 17) % 15) - 6.2];
    const probe: ScreenRay = { origin, direction: [-0.45, 0.2, 1] };
    for (const query of [
      (s: typeof scene) => s.raycast(probe),
      (s: typeof scene) => s.closestPoint(origin),
    ]) {
      const hits: SurfaceHit[] = faces.flatMap((f, triangleIndex) => {
        const hit = query(f);
        return hit ? [{ ...hit, triangleIndex }] : [];
      });
      expect(query(scene)).toEqual(hits.sort((a, b) => a.distance - b.distance)[0] ?? null);
    }
  }
});

it('[API-R075] rejects invalid buffers and queries even on empty surfaces', () => {
  const g = mesh(...deck(0));
  for (const invalid of [
    null,
    {},
    mesh([1, 2, 3]),
    { ...g, bones: Uint16Array.of(0, 1, 0) },
    { ...g, bones: new Uint16Array(0) },
    mesh(...deck(Number.NaN)),
    { ...g, positions: g.positions.slice().fill(0, 3, 4) },
  ]) {
    expectModelerError(() => createSurfaceIndex(invalid as GeometryBuffers), 'API-E004');
  }
  const s = createSurfaceIndex(mesh());
  expect(s.raycast(ray)).toBeNull();
  expect(s.closestPoint([0, 0, 0])).toBeNull();
  for (const p of [
    null,
    [0, 1],
    [0, 0, Number.NaN],
    [1, 0, Number.POSITIVE_INFINITY],
    [1e100, 1, 2],
  ]) {
    expectModelerError(() => s.closestPoint(p as unknown as Vec3), 'API-E004');
    expectModelerError(() => s.raycast({ ...ray, origin: p as unknown as Vec3 }), 'API-E004');
  }
  for (const bad of [
    null,
    {},
    [],
    { ...ray, direction: [0, 0, 0] },
    { ...ray, direction: [Number.NaN, 0, 1] },
  ]) {
    expectModelerError(() => s.raycast(bad as ScreenRay), 'API-E004');
  }
  for (const bad of [
    null,
    [],
    { maxDistance: Number.NaN },
    { maxDistance: -1 },
    { maxDistance: '3' },
  ]) {
    expectModelerError(() => s.raycast(ray, bad as never), 'API-E004');
    expectModelerError(() => s.closestPoint(ray.origin, bad as never), 'API-E004');
  }
  for (const minDistance of [-1, 2, Number.POSITIVE_INFINITY, Number.NaN]) {
    expectModelerError(() => s.raycast(ray, { minDistance, maxDistance: 1 }), 'API-E004');
  }
});
