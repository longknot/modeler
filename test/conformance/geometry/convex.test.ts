import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { type Tuple, prepareConvexProfile } from '../../../src/geometry/convex.js';
import { buildIntermediateGeometry } from '../../../src/geometry/index.js';
import type { CommandStream, Quat } from '../../../src/ir/index.js';
import { stream } from './linerule-helpers.js';

const block = `startshape MAIN
rule MAIN { BLOCK {} }
rule BLOCK { MOVETO {z -2} LINETO(SECTION) {z 4} }
rule SECTION {
  VERTEX {x -3 y -3} VERTEX {x -3 y 3}
  VERTEX {x 3 y 3} VERTEX {x 3 y -3}
  CLOSE CAP
}`;

function capture(input: CommandStream) {
  const result = buildIntermediateGeometry(input);
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.mesh;
}

function prepare(input: CommandStream) {
  const result = prepareConvexProfile(capture(input));
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result;
}

function side([a, b, c, h]: Tuple, [x, y, z, w]: Tuple) {
  return a * x + b * y + c * z - h * w;
}

it('[GEO-R088] preserves scaled profile points under quaternion sign changes', () => {
  const input = stream(block);
  const segment = input.commands[0];
  if (segment?.kind !== 'segment') throw Error('Missing sweep');
  const quarter = (orientation: Quat) => {
    const cmd = {
      ...segment,
      from: { ...segment.from, orientation, scale: 1.5 },
      to: { ...segment.to, orientation, scale: 1.5 },
    };
    return prepare({ ...input, commands: [cmd] });
  };
  const result = quarter([0, 0, 1, 1]);
  expect(quarter([0, 0, -1, -1])).toEqual(result);
  expect(result.vertices[0]).toEqual([9n, -9n, -4n, 2n]);
  expect(result.vertices).toHaveLength(8);
  for (const [x, y, z, w] of result.vertices) {
    expect([x * x, y * y, z * z, w]).toEqual([81n, 81n, 16n, 2n]);
  }
  expect(result.planes).toContainEqual([2n, 0n, 0n, 9n]);
  expect(result.planes).toContainEqual([0n, 0n, -1n, 2n]);
});

it('[GEO-R089] recovers six outward planes on the tilted block', () => {
  const mesh = capture(stream(block.replace('BLOCK {}', 'BLOCK {rx 27 ry 31}')));
  const original = structuredClone(mesh);
  const r = prepareConvexProfile(mesh);
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  expect(prepareConvexProfile(mesh)).toEqual(r);
  expect(mesh).toEqual(original);
  expect(r.vertices).toHaveLength(8);
  expect(r.faces).toHaveLength(12);
  expect(r.planes).toHaveLength(6);
  for (const plane of r.planes) {
    const sides = r.vertices.map((p) => side(plane, p));
    expect(sides.filter((s) => s === 0n)).toHaveLength(4);
    expect(sides.filter((s) => s < 0n)).toHaveLength(4);
  }
  const seen = new Set<number>();
  for (const [i, face] of r.faces.entries()) {
    const [a, b, c] = mesh.indices.slice(3 * i, 3 * i + 3);
    expect([
      [a, b, c],
      [a, c, b],
    ]).toContainEqual(face);
    const id = r.planes.findIndex((plane) =>
      face.every((j) => side(plane, r.vertices[j] as Tuple) === 0n),
    );
    expect(id).toBeGreaterThanOrEqual(0);
    // Origin is strictly inside this block. Outward winding gives positive
    // signed tetrahedron volume even without dividing by the positive w's.
    const [p, q, t] = face.map((j) => r.vertices[j]) as [Tuple, Tuple, Tuple];
    const det =
      p[0] * (q[1] * t[2] - q[2] * t[1]) +
      p[1] * (q[2] * t[0] - q[0] * t[2]) +
      p[2] * (q[0] * t[1] - q[1] * t[0]);
    expect(det).toBeGreaterThan(0n);
    seen.add(id);
  }
  expect([...seen]).toEqual([0, 1, 2, 3, 4, 5]);
});

it('[GEO-R090] rejects unsupported meshes without returning partial planes', () => {
  const hollow = readFileSync(
    new URL('../../fixtures/models/compound-hollow.mdg', import.meta.url),
    'utf8',
  );
  const input = stream(block);
  const segment = input.commands[0];
  if (segment?.kind !== 'segment') throw Error('Missing sweep');
  const onBone = { ...segment, from: { ...segment.from, bone: 1 }, to: { ...segment.to, bone: 1 } };
  const concave = block.replace('VERTEX {x 3 y 3}', 'VERTEX {x 0 y 0} VERTEX {x 3 y 3}');
  for (const operand of [
    { ...input, commands: [] },
    { ...input, commands: [onBone] },
    stream(block.replace('CLOSE CAP', 'CLOSE')),
    stream(hollow),
    stream(concave),
    stream('startshape S\nrule S { BALL {} }'),
  ]) {
    const mesh = capture(operand);
    const original = structuredClone(mesh);
    const r = prepareConvexProfile(mesh);
    expect(r).toMatchObject({ ok: false, diagnostics: [{ code: 'GEO-E008' }] });
    expect(r).not.toHaveProperty('planes');
    expect(mesh).toEqual(original);
  }
  // At the binade boundary, spacing differs below and above the center.
  const at = (e: number) => capture(stream(block.replace('BLOCK {}', `BLOCK {x ${2 ** e}}`)));
  const distinct = at(55);
  expect(distinct.positions).toHaveLength(8);
  expect(prepareConvexProfile(distinct).ok).toBe(true);
  const collapsed = at(56);
  expect(collapsed.positions).toHaveLength(4);
  expect(prepareConvexProfile(collapsed).diagnostics[0]?.message).toMatch(/Conflicting placements/);
  const oversized = capture(stream(block.replace('BLOCK {}', '210*{x 10} BLOCK {}')));
  expect((oversized.positions.length * oversized.indices.length) / 3).toBeGreaterThan(4000000);
  expect(prepareConvexProfile(oversized).diagnostics[0]?.message).toMatch(/budget/);
});
