import earcut from 'earcut';
import { afterEach, expect, it, vi } from 'vitest';
import { triangulateCap } from '../../../src/geometry/compound-cap.js';
import { compoundProfile } from '../../../src/geometry/compound-profile.js';
import { buildIntermediateGeometry } from '../../../src/geometry/index.js';
import { stream } from './linerule-helpers.js';

vi.mock('earcut', async (original) => {
  const actual = await original<typeof import('earcut')>();
  return { ...actual, default: vi.fn(actual.default) };
});
afterEach(async () => {
  const actual = await vi.importActual<typeof import('earcut')>('earcut');
  vi.mocked(earcut).mockReset().mockImplementation(actual.default);
});

const bar = `startshape BAR
rule BAR { MOVETO {} LINETO(SECTION) {z 1} }
`;
const plate = 'VERTEX {x -2} VERTEX {x -2 y 2} VERTEX {x 7 y 2} VERTEX {x 7} CLOSE';
const windows = `rule WINDOWS { CONTOUR {x .5 WINDOW} CONTOUR {x 4.5 WINDOW} }
rule WINDOW { VERTEX {y .5} VERTEX {x 1 y .5} VERTEX {x 1 y 1.5} VERTEX {y 1.5} CLOSE }`;
const aligned = `${bar} rule SECTION { CONTOUR {${plate}} WINDOWS CAP } ${windows}`;
const cut = `${bar} rule SECTION = difference(profile(PLATE),profile(WINDOWS))
rule PLATE { ${plate} CAP } ${windows}`;
const rectangle = (extra = '') => `${bar} rule SECTION { CONTOUR {
  VERTEX {} ${extra} VERTEX {x 3} VERTEX {x 3 y 1} VERTEX {y 1} CLOSE
} CAP }`;

function contours(source: string) {
  const result = stream(source).lineProfiles?.SECTION?.contours;
  if (!result) throw Error('Missing contours');
  return result;
}

it('[GEO-R091] closes aligned windows in compound and Boolean sweeps', () => {
  for (const source of [aligned, cut]) {
    const input = stream(source);
    const result = buildIntermediateGeometry(input);
    if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
    const { indices, positions, edges } = result.mesh;
    expect(positions).toHaveLength(24);
    expect(indices).toHaveLength(52 * 3);
    expect(edges).toHaveLength(78);
    expect(edges.every((edge) => edge.corners.length === 2)).toBe(true);
    for (const z of [0, 1]) {
      let count = 0;
      let area = 0;
      for (let i = 0; i < indices.length; i += 3) {
        const [a, b, c] = indices.slice(i, i + 3).map((id) => positions[id]);
        if (!a || !b || !c || a[2] !== z || b[2] !== z || c[2] !== z) continue;
        count++;
        area += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      }
      expect([count, area]).toEqual([14, 16]);
    }
    expect(buildIntermediateGeometry(input)).toEqual(result);
  }
});

it('[GEO-R091] distinguishes a positive turn lost to cancellation from a flat ear', () => {
  const u = Number.EPSILON;
  // (1 + u)^2 - (1 + 2u) rounds to zero but the exact turn is positive.
  const ids = [0, 1, 2, 0, 2, 3];
  vi.mocked(earcut).mockReturnValue(ids);
  expect(triangulateCap([0, 0, 1 + u, 1, 1 + 2 * u, 1 + u, 0, 2], [], 1 + 2 * u)).toEqual(ids);
  expect(earcut).toHaveBeenCalledTimes(1);
  expect(() => triangulateCap([0, 0, 1, 1, 1 + u, 1 + u, 0, 2], [], 1 + u)).toThrow();
});

it('[GEO-R092] keeps valid indices and retries only failed groups in shear space', () => {
  const direct = compoundProfile(contours(rectangle()));
  expect(earcut).toHaveBeenCalledTimes(1);
  expect(direct.triangles.flat()).toEqual(vi.mocked(earcut).mock.results[0]?.value);
  const input = contours(aligned);
  const copy = structuredClone(input);
  const cap = compoundProfile(input);
  expect(earcut).toHaveBeenCalledTimes(3);
  const flat = cap.points.flatMap(({ position: [x, y] }) => [x, y]);
  expect(earcut).toHaveBeenNthCalledWith(2, flat, [4, 8]);
  expect(earcut).toHaveBeenNthCalledWith(
    3,
    cap.points.flatMap(({ position: [x, y] }) => [x, y + x]),
    [4, 8],
  );
  expect(cap.triangles.flat()).toEqual(vi.mocked(earcut).mock.results[2]?.value);
  expect(input).toEqual(copy);
});

it('[GEO-R093] restores collinear wall segments with original vertices', () => {
  const input = contours(rectangle('VERTEX {x 1} VERTEX {x 2}'));
  vi.mocked(earcut).mockReturnValue([0, 3, 4, 0, 4, 5]);
  const cap = compoundProfile(input);
  expect(earcut).toHaveBeenCalledTimes(2);
  expect(cap.triangles).toEqual([
    [0, 1, 4],
    [1, 2, 4],
    [2, 3, 4],
    [0, 4, 5],
  ]);
  cap.points.forEach((point, i) => expect(point).toBe(input[0]?.points[i]));
});

it('[GEO-R093] closes bridges when different holes align on each scan axis', () => {
  // The squares line up in XY. The parallelograms line up after y += x.
  const source = `${bar} rule SECTION {
    CONTOUR { VERTEX {} VERTEX {x 12} VERTEX {x 12 y 12} VERTEX {y 12} CLOSE }
    CONTOUR {x 1 y 2 SQUAREHOLE} CONTOUR {x 4 y 2 SQUAREHOLE}
    CONTOUR {x 1 y 10 SLANTED} CONTOUR {x 4 y 7 SLANTED} CAP
  }
  rule SQUAREHOLE { VERTEX {} VERTEX {y 1} VERTEX {x 1 y 1} VERTEX {x 1} CLOSE }
  rule SLANTED { VERTEX {} VERTEX {y 1} VERTEX {x 1} VERTEX {x 1 y -1} CLOSE }`;
  const result = buildIntermediateGeometry(stream(source));
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  expect(vi.mocked(earcut).mock.results.map((r) => r.value.length / 3)).toEqual([24, 24]);
  expect(result.mesh.indices).toHaveLength((40 + 2 * 26) * 3);
  expect(result.mesh.edges.every((e) => e.corners.length === 2)).toBe(true);
});

it('[GEO-R094] rejects irreparable caps even with matching area', () => {
  const input = stream(rectangle());
  for (const ids of [[0, 1, 2, 0, 1, 3], [0, 2, 1, 0, 2, 3], [0, 1, 2, 0, 2, 9], []]) {
    vi.mocked(earcut).mockReturnValue(ids);
    expect(buildIntermediateGeometry(input)).toMatchObject({
      ok: false,
      mesh: null,
      diagnostics: [{ code: 'GEO-E005' }],
    });
  }
  // Nearly straight and well within the area tolerance. Never snap this vertex.
  vi.mocked(earcut).mockReturnValue([0, 2, 3, 0, 3, 4]);
  expect(buildIntermediateGeometry(stream(rectangle('VERTEX {x 1 y .000000001}')))).toMatchObject({
    ok: false,
    mesh: null,
    diagnostics: [{ code: 'GEO-E005' }],
  });
});
