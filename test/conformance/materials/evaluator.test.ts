import { expect, it } from 'vitest';
import { stream, TRI, evaluated, geometry, source } from './helpers.js';
it('[MAT-R004] scopes nested rules and snapshots PUSH POP RESET', () => {
  const g = geometry(
    source(
      `MATERIAL { glossiness .4 metallicity 1 } CHILD {} ${TRI} PUSH MATERIAL { glossiness .7 } ${TRI} POP ${TRI} RESET ${TRI}`,
      `rule CHILD { MATERIAL { glossiness .95 } ${TRI} }`,
    ),
  );
  expect(Array.from(g.materialIds ?? [])).toEqual([0, 1, 2, 1, 0xffffffff]);
  expect(g.materials?.map((m) => m.glossiness)).toEqual([0.95, 0.4, 0.7]);
  expect(g.materials?.every((m) => m.metallicity === 1)).toBe(true);
});
it('[MAT-R005] uses absolute repeat assignments and live first-sample RGB fallback', () => {
  const g = geometry(
    source(`MATERIAL { glossiness .8 } 2 * { x 1 } { MATERIAL { glossiness .2 } R .1 ${TRI} }`),
  );
  expect(g.materials?.map((m) => m.glossiness)).toEqual([0.2, 0.2]);
  expect(g.materials?.map((m) => m.baseColor[0])).toEqual([0.1, 0.2]);
  const explicit = geometry(source(`MATERIAL { basecolor .4 .5 .6 } R 1 ${TRI}`));
  expect(explicit.materials?.[0]?.baseColor).toEqual([0.4, 0.5, 0.6]);
});
it('[MAT-R010] repeats deterministically and rejects reachable material tracks and profiles', () => {
  const text = source('MATERIAL {} BALL {}');
  expect(stream(text)).toEqual(stream(text));
  const track = source('OBJ {}', 'rule OBJ : MOVE { BALL {} } rule MOVE { MATERIAL {} FRAME {} }');
  expect(evaluated(track)).toMatchObject({ ok: false, diagnostics: [{ code: 'MAT-E004' }] });
  const profile = `linerule P\n${source('LINETO { z 1 }', 'rule P { VERTEX { MATERIAL {} } VERTEX {x 1} }')}`;
  expect(evaluated(profile)).toMatchObject({ ok: false, diagnostics: [{ code: 'MAT-E004' }] });
});
it('[MAT-R011] preserves RGBA and all generic weights independently of transmission', () => {
  const body = `R .2 G .3 B .4 A .7 u 1 v 2 H 3 L 4 ${TRI}`;
  const old = geometry(source(body));
  const next = geometry(source(`MATERIAL {transmission 1} ${body}`));
  expect(next.colors).toEqual(old.colors);
  expect(next.weights).toEqual(old.weights);
  expect(next.materials?.[0]?.transmission).toBe(1);
});
it('[MAT-R012] transports HDR emission without modifying LIGHT outputs', () => {
  const body = source('MATERIAL {emission 10 2 1} BALL {}');
  const s = stream(`${body}\nlightrule LIGHTS\nrule LIGHTS { LIGHT {R 1} }`);
  expect(s.lights).toHaveLength(1);
  expect(geometry(body).materials?.[0]?.emission).toEqual([10, 2, 1]);
});

it('[MAT-R010] rejects material assignments hidden inside ignored nested command-body constructs', () => {
  for (const body of ['BALL { 2 * { x 1 } { MATERIAL {} } }', 'BALL { FRAME { MATERIAL {} } }'])
    expect(evaluated(source(body))).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'MAT-E004' }],
    });
});
