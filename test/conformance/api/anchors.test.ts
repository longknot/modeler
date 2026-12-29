import { expect, it } from 'vitest';
import { createModeler } from '../../../src/index.js';
import { parseDocument, serializeDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { ManualScheduler } from '../animation/retained-helpers.js';
import { expectModelerError, fakeBackend } from './helpers.js';

function compile(text: string) {
  const backend = fakeBackend();
  const view = createModeler({ backend, scheduler: new ManualScheduler() });
  expect(view.compile(text)).toEqual({ ok: true, diagnostics: [] });
  return { view, backend };
}
it('[LANG-R047] parses labels after arguments and rejects malformed suffixes', () => {
  const shape = (body: string) => parse(`startshape S\nrule S { ${body} }`);
  expect(
    shape(
      'MESH("Tree")["oak"] {} LINETO(P)["end"] {x 1} sample(R,1)["clock"] {} 2 * {x 2} BALL["fruit"] {}',
    ).ok,
  ).toBe(true);
  for (const n of [0, 257])
    expect(shape(`DOOR["${'a'.repeat(n)}"]`).diagnostics[0]?.code).toBe('LANG-E009');
  expect(shape(`DOOR["${'a'.repeat(256)}"]`).ok).toBe(true);
  for (const body of [
    'DOOR[1]',
    'DOOR[""]',
    'DOOR["a"]["b"]',
    'ANCHOR["a"',
    `DOOR["${'a'.repeat(257)}"]`,
    'DOOR[name]',
    'DOOR["a","b"]',
  ])
    expect(shape(body).ok, body).toBe(false);
});
it('[IR-R048] preserves and validates literal labels in SceneDef', () => {
  const source = 'startshape S\nrule S { ANCHOR["door.A"] {x 1} }';
  const parsed = parse(source);
  if (!parsed.ok) throw Error('parse');
  const result = lowerProgram(parsed.ast, source);
  if (!result.ok) throw Error('lower');
  const json = serializeDocument(result.document);
  expect(json).toContain('"anchor":"door.A"');
  expect(parseDocument(json).value).toEqual(result.document);
  for (const invalid of [3, null, '', 'x'.repeat(257)])
    expect(
      parseDocument(json.replace('"door.A"', JSON.stringify(invalid))).diagnostics[0]?.code,
    ).toBe('IR-E002');
});
it('[EVAL-R033] captures entry transforms in traversal order', () => {
  for (const mode of ['dfs', 'bfs']) {
    const { view } = compile(`startshape S
evalmode ${mode}
rule S { HOUSE["house"] { x 5 } HOUSE["house"] { x -5 } }
rule HOUSE { DOOR["entrance"] { z 2 } }
rule DOOR { BALL["panel"] { y 1 } }`);
    expect(view.getAnchors().map((a) => a.name)).toEqual(
      mode === 'dfs'
        ? ['house', 'entrance', 'panel', 'house', 'entrance', 'panel']
        : ['house', 'house', 'entrance', 'panel', 'entrance', 'panel'],
    );
    expect(view.getAnchor('entrance', 1)?.position).toEqual([-5, 0, 2]);
    expect(view.getAnchor('panel')?.position).toEqual([5, 1, 2]);
    view.dispose();
  }
});
it('[EVAL-R034] standalone anchors preserve geometry and continuation', () => {
  const body = (marker: string) => `startshape S
rule S { MOVETO {} LINETO {z 1} ${marker} LINETO {z 1} }
`;
  const { view } = compile(body('ANCHOR["spawn"] {x 7}'));
  const reference = compile(body('')).view;
  expect(view.getGeometry()).toEqual(reference.getGeometry());
  expect(view.getAnchor('spawn')?.position).toEqual([7, 0, 1]);
  view.dispose();
  reference.dispose();
  const c = compile(
    'startshape S\nrule S dynamic { CHILD {} ANCHOR["origin"] {x 7} \\ BALL["tip"] {} }\nrule CHILD { x 3 }',
  ).view;
  expect(c.getAnchor('tip')?.position).toEqual([3, 0, 0]);
  c.dispose();
});
it('[ANIM-R086] follows retained and dynamic animation', () => {
  for (const mode of ['rigid', 'dynamic']) {
    const { view, backend } = compile(`startshape S
duration 2
fps 1
${mode === 'rigid' ? 'param live float X = 0 [-10,10]' : ''}
rule S : MOVE ${mode} { ARM["arm"] {x ${mode === 'rigid' ? '$X' : '2'}} }
rule ARM { ANCHOR["grip"] {z 3} VERTEX {} VERTEX {x 1} VERTEX {y 1} }
rule MOVE { FRAME {} FRAME { y 2 } }`);
    view.batch(() => {
      if (mode === 'rigid') view.setLiveParams({ X: 2 });
      view.seek(1);
      expect(view.getAnchor('grip')?.position).toEqual([2, 2, 3]);
    });
    view.seek(0);
    expect(view.getAnchor('arm')?.position).toEqual([2, 0, 0]);
    if (mode === 'rigid') expect(backend.state.uploads).toHaveLength(1);
    view.dispose();
  }
});
it('[API-R066] returns detached occurrences and handles lifecycle', () => {
  const view = createModeler({ backend: fakeBackend() });
  expectModelerError(() => view.getAnchors(), 'API-E004');
  expect(view.compile('startshape S\nrule S { 3 * {x 1} ANCHOR["point"] {s 2 rz 90} }').ok).toBe(
    true,
  );
  const all = view.getAnchors('point');
  expect(all.map((a) => a.index)).toEqual([0, 1, 2]);
  expect(all[0]?.matrix[1]).toBeCloseTo(2);
  expect(all[0]?.rotation[2]).toBeCloseTo(Math.SQRT1_2);
  expect(all[0]?.scale).toBe(2);
  all[0]?.matrix.fill(0);
  expect(view.getAnchor('point')?.matrix[1]).toBeCloseTo(2);
  expect(view.getAnchor('Point')).toBeNull();
  expect(view.getAnchor('point', -1)).toBeNull();
  expect(view.getAnchor('point', 3)).toBeNull();
  expect(view.compile('startshape S\nrule S { BALL {} }').ok).toBe(true);
  expect(view.getAnchors()).toEqual([]);
  view.dispose();
  expectModelerError(() => view.getAnchor('point'), 'API-E001');
});
it('[EVAL-R033] preserves labels in aliased shared rules, samples and pruned recursion', () => {
  const view = createModeler({
    backend: fakeBackend(),
    resolver: { resolve: () => `rule ROOM shared { ANCHOR["socket"] { x 1 } BALL["light"] {} }` },
  });
  expect(
    view.compile(`import "kit" as Kit
startshape WORLD
minsize .2
rule WORLD { ANCHOR {} sample(Kit.ROOM,0)["room"] {x 3} NODE["twig"] {} }
rule ANCHOR { ANCHOR["marker"] {z 4} }
rule NODE { NODE["twig"] {s .5} }`),
  ).toEqual({ ok: true, diagnostics: [] });
  expect(view.getAnchors().map((a) => a.name)).toEqual([
    'marker',
    'room',
    'socket',
    'light',
    'twig',
    'twig',
    'twig',
  ]);
  expect(view.getAnchor('socket')?.position).toEqual([4, 0, 0]);
  expect(view.getAnchors('twig').map((a) => a.scale)).toEqual([1, 0.5, 0.25]);
  view.dispose();
});
it('[ANIM-R086] separates camera keys and iterator samples from named placements', () => {
  const { view, backend } = compile(`startshape S
duration 2
fps 1
camerarule EYE
rule EYE {FRAME {z -5} FRAME {z -6}}
rule KEYS {FRAME["ignored"] {} FRAME {x 1} FRAME {x 1}}
rule S { PATH["base"] { y 2 } FOLLOW {} }
rule PATH * KEYS { ANCHOR["point"] {} }
rule FOLLOW : KEYS { ANCHOR["moving"] {y 1} }`);
  view.seek(1);
  expect(view.getAnchors('base')).toHaveLength(1);
  expect(view.getAnchors('point').map((a) => a.position)).toEqual([
    [0, 2, 0],
    [1, 2, 0],
    [2, 2, 0],
  ]);
  expect(view.getAnchor('moving')?.position).toEqual([1, 1, 0]);
  expect(view.getAnchor('ignored')).toBeNull();
  expect(backend.state.renders.at(-1)?.bones).toHaveLength(1);
  view.dispose();
});
it('[ANIM-R086] refreshes the anchors of mixed rigid and dynamic parts', () => {
  const backend = { ...fakeBackend(), uploadParts() {} };
  const view = createModeler({ backend, scheduler: new ManualScheduler() });
  expect(
    view.compile(`startshape S
duration 2
fps 1
rule S { BALL["fixed"] {} MOVING {} }
rule MOVING : KEYS dynamic { BALL["ball"] {} }
rule KEYS {FRAME {} FRAME {x 3}}`),
  ).toEqual({ ok: true, diagnostics: [] });
  view.seek(1);
  expect(view.getAnchors().map((a) => a.position)).toEqual([
    [0, 0, 0],
    [3, 0, 0],
  ]);
  view.dispose();
});

it('[EVAL-R034] keeps shared capped sweeps isolated across markers', () => {
  const source = `startshape S
linerule EDGE
rule S { BLADE {} }
rule BLADE shared { MOVETO {} ANCHOR["p"] {} LINETO {z 1} ANCHOR["p"] {} LINETO {z 2} ANCHOR["p"] {} NEWLINE {} }
rule EDGE { 4*{rz 90} VERTEX {x .1} CLOSE CAP }`;
  const { view } = compile(source);
  const reference = compile(source.replaceAll('ANCHOR["p"] {}', '')).view;
  expect(view.getGeometry()).toEqual(reference.getGeometry());
  expect(view.getAnchors().map((a) => a.position[2])).toEqual([0, 1, 3]);
  view.dispose();
  reference.dispose();
});
it('[EVAL-R034] ignores standalone anchors inside live camera definitions', () => {
  const { view } = compile(`startshape S
param live float X = 0 [-2,2]
camerarule EYE
rule EYE { ANCHOR["mark"] {} FRAME {x $X z -4} }
rule S { BALL {} }`);
  view.setLiveParams({ X: 2 });
  expect(view.getAnchors()).toEqual([]);
  view.dispose();
});
