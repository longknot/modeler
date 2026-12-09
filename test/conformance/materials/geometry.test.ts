import { expect, it } from 'vitest';
import { buildGeometry } from '../../../src/geometry/index.js';
import { stream, TRI, geometry, source } from './helpers.js';
it('[MAT-R002] leaves legacy attributes and optional layout unchanged', () => {
  const g = geometry(source(TRI));
  expect(g.materials).toBeUndefined();
  expect(g.materialIds).toBeUndefined();
  const m = geometry(source(`MATERIAL {} ${TRI}`));
  for (const k of ['positions', 'normals', 'colors', 'weights', 'bones'] as const)
    expect(m[k]).toEqual(g[k]);
});
it('[MAT-R015] interns exact values deterministically without quantizing nearly equal records', () => {
  const text = source(
    `MATERIAL {glossiness .5} ${TRI} ${TRI} MATERIAL {glossiness .50000000001} ${TRI}`,
  );
  const a = geometry(text);
  expect(a.materials).toHaveLength(2);
  expect(Array.from(a.materialIds ?? [])).toEqual([0, 0, 1]);
  expect(geometry(text)).toEqual(a);
});
it('[MAT-R016] selects first samples across explicit and legacy boundaries with immutable records', () => {
  const text = source(
    'VERTEX {} MATERIAL {glossiness .2} VERTEX {x 1} VERTEX {y 1} VERTEX {} MATERIAL {glossiness .8} VERTEX {x 1} VERTEX {y 1}',
  );
  const g = geometry(text);
  expect(Array.from(g.materialIds ?? [])).toEqual([0xffffffff, 0]);
  expect(g.materials?.[0]?.glossiness).toBe(0.2);
  expect(buildGeometry(stream(source(`MATERIAL {} ${TRI} VERTEX {}`)))).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'MAT-E003' }],
  });
});
it('[MAT-R006] carries materials across BALL analytic/fallback, lines, blends, profiles and caps', () => {
  for (const command of ['BALL {}', 'LINETO {x 2}', 'SLINETO {x 2}', 'BLENDTO {x 2}']) {
    const g = geometry(source(`MATERIAL {glossiness .9} ${command}`));
    expect(g.materialIds?.length).toBe(g.positions.length / 12);
    expect(g.materials?.[0]?.glossiness).toBe(0.9);
    if (command.startsWith('BALL')) expect(g.primitives?.[0]?.materialId).toBe(0);
  }
  const profile = `linerule P\n${source(
    'MATERIAL {metallicity 1} MOVETO {z -1} LINETO {z 1}',
    'rule P { VERTEX {x 1} VERTEX {y 1} VERTEX {x -1} VERTEX {y -1} CLOSE CAP }',
  )}`;
  const g = geometry(profile);
  expect(g.materialIds?.length).toBe(g.positions.length / 12);
  expect(g.materials?.every((m) => m.metallicity === 1)).toBe(true);
});

it('[MAT-R006] uses invocation materials for isosurfaces under winding reversal and from-endpoint materials on line quads', () => {
  const definition = 'isosurface BLOB { xyz -1 1 4 function { x*x+y*y+z*z-.5 } }';
  for (const scale of [1, -1]) {
    const g = geometry(source(`MATERIAL {glossiness .3} BLOB {s ${scale}}`, definition));
    expect(g.materialIds?.length).toBe(g.positions.length / 12);
    expect(g.materialIds?.length).toBeGreaterThan(0);
    expect(g.materials?.[0]?.glossiness).toBe(0.3);
  }
  const line = geometry(
    source('MATERIAL {glossiness .2} LINETO {x 1 MATERIAL {glossiness .9}} LINETO {y 1}'),
  );
  expect(line.materials?.map((m) => m.glossiness)).toEqual([0.2, 0.9]);
  expect(Array.from(line.materialIds ?? [])).toEqual([0, 0, 1, 1]);
});
