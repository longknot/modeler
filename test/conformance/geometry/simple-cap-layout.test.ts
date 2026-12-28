import earcut from 'earcut';
import { afterEach, expect, it, vi } from 'vitest';
import { buildIntermediateGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Vec4 } from '../../../src/ir/index.js';
import { stream } from './linerule-helpers.js';

vi.mock('earcut', async (original) => {
  const actual = await original<typeof import('earcut')>();
  return { ...actual, default: vi.fn(actual.default) };
});
afterEach(() => {
  vi.clearAllMocks();
});

function sweep(profile: string, axis = 'z') {
  return stream(`startshape BODY
    linerule RIM
    rule BODY { MOVETO {} LINETO { ${axis} 1 } }
    rule RIM { ${profile} CLOSE CAP }`);
}

function mesh(input: CommandStream) {
  const built = buildIntermediateGeometry(input);
  if (!built.ok) throw Error(JSON.stringify(built.diagnostics));
  return built.mesh;
}

const circle = '48*{rz 7.5} VERTEX {x 1}';

it('[GEO-R115] distributes cap diagonals and keeps both ends closed and outward', () => {
  for (const [input, axis, u, v] of [
    [sweep(circle), 2, 0, 1],
    [sweep('48*{rz -7.5} VERTEX {x 1}'), 2, 0, 1],
    [sweep('48*{rx 7.5} VERTEX {y 1}', 'x'), 0, 1, 2],
  ] as const) {
    const { indices, positions, edges } = mesh(input);
    expect(mesh(input).indices).toEqual(indices);
    expect(edges.every((edge) => edge.corners.length === 2)).toBe(true);
    expect(indices).toHaveLength((96 + 2 * 46) * 3);
    for (const end of [0, 1]) {
      const counts = Array<number>(positions.length).fill(0);
      let area = 0;
      const start = 96 * 3 + end * 46 * 3;
      for (let i = start; i < start + 46 * 3; i += 3) {
        const [a, b, c] = indices.slice(i, i + 3).map((id) => {
          counts[id] = (counts[id] ?? 0) + 1;
          return positions[id];
        });
        if (!a || !b || !c) throw Error('Missing cap vertex');
        expect([a[axis], b[axis], c[axis]]).toEqual([end, end, end]);
        const cross = (b[u] - a[u]) * (c[v] - a[v]) - (b[v] - a[v]) * (c[u] - a[u]);
        expect(cross * (end ? 1 : -1)).toBeGreaterThan(0);
        area += Math.abs(cross) / 2;
      }
      expect(area).toBeCloseTo(24 * Math.sin(Math.PI / 24), 8);
      expect(Math.max(...counts)).toBeLessThanOrEqual(12);
    }
  }
});

it('[GEO-R115] keeps first-ear diagonals for varying attributes and rejected candidates', () => {
  const input = sweep(circle);
  const profile = input.lineProfile;
  if (!profile) throw Error('Missing profile');
  vi.mocked(earcut).mockReturnValueOnce([]).mockReturnValueOnce([]);
  const fallback = mesh(input).indices;
  expect(earcut).toHaveBeenCalledTimes(2);
  for (const end of [0, 1]) {
    const start = 96 * 3 + end * 46 * 3;
    const cap = fallback.slice(start, start + 46 * 3);
    expect(cap.filter((id) => id === cap[0])).toHaveLength(46);
  }
  for (const key of ['color', 'weight'] as const) {
    const points = profile.points.map((point, i) => {
      if (i !== 1) return point;
      const [x, y, z, w] = point[key];
      const changed: Vec4 = [x, y, z, w + 0.125];
      return { ...point, [key]: changed };
    });
    expect(mesh({ ...input, lineProfile: { ...profile, points } }).indices).toEqual(fallback);
  }
  expect(earcut).toHaveBeenCalledTimes(2);
});

it('[GEO-R115] limits the new layout to strictly convex rings with at least five vertices', () => {
  const square = 'VERTEX {} VERTEX {x 2} VERTEX {x 2 y 2} VERTEX {y 2}';
  mesh(sweep(square));
  mesh(sweep(`${square} VERTEX {y 1}`));
  mesh(sweep(`${square} VERTEX {x .5 y 1}`));
  expect(earcut).not.toHaveBeenCalled();
  mesh(sweep('5*{rz 72} VERTEX {x 1}'));
  expect(earcut).toHaveBeenCalledTimes(1);
});
