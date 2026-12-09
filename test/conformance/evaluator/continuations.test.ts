import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { createModeler } from '../../../src/index.js';
import { validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function document(source: string) {
  const p = parse(source);
  if (!p.ok) throw Error(JSON.stringify(p.diagnostics));
  const l = lowerProgram(p.ast, source);
  if (!l.ok) throw Error('lower');
  return l.document;
}

const slash = String.fromCharCode(92);

const source = (body: string, mode = 'dfs') =>
  `evalmode ${mode}\nstartshape M\nrule M {${body}}\nrule MOVE {z 1 VERTEX}`;

function run(s: string) {
  return evaluate(document(s).scene, { seed: 0, t: 0, rng: createMulberry32() });
}

function zs(s: string) {
  const r = run(s);
  if (!r.ok) throw Error(JSON.stringify(r.diagnostics));
  return r.stream.commands.flatMap((c) => (c.kind === 'vertex' ? [c.frame.position[2]] : []));
}

it('[LANG-R027] syntax and placement', () => {
  expect(parse(source(String.raw`MOVE {} \ MOVE {}`)).ok).toBe(true);
  expect(parse(source(String.raw`\ 3*{} MOVE {}`)).ok).toBe(true);
  for (const bad of [
    slash,
    `${slash + slash} MOVE`,
    String.raw`\ z 1`,
    String.raw`\ {MOVE}`,
    String.raw`\ MATERIAL {}`,
  ])
    expect(parse(source(bad)).ok).toBe(false);
});

it('[IR-R037] metadata roundtrip and invalid flags', () => {
  const d = document(source(String.raw`MOVE \ MOVE`));
  const json = JSON.stringify(d);
  expect(json).toContain('"continuation":true');
  expect(validateDocument(JSON.parse(json)).ok).toBe(true);
  expect(
    validateDocument(JSON.parse(json.replace('"continuation":true', '"continuation":7'))).ok,
  ).toBe(false);
});

it('[EVAL-R026] chains exits while preserving unmarked local isolation', () => {
  expect(zs(source('MOVE MOVE MOVE'))).toEqual([1, 1, 1]);
  expect(zs(source(String.raw`MOVE \ MOVE \ MOVE`))).toEqual([1, 2, 3]);
  expect(zs(source(String.raw`MOVE \ MOVE MOVE`))).toEqual([1, 2, 2]);
  expect(zs(source(String.raw`\ MOVE`))).toEqual([1]);
  expect(zs(source(String.raw`MOVE \ 2*{z 1} VERTEX`))).toEqual([1, 2, 3]);
});

it('[EVAL-R026] nested helpers and camera tracks retain frame transfer', () => {
  expect(zs(`${source(String.raw`NEST \ MOVE`)}\nrule NEST {MOVE}`)).toEqual([1, 2]);
  const r = run(
    `${source('VERTEX')}\n${String.raw`camerarule C
rule C {TRACKSTEP \ TRACKSTEP}
rule TRACKSTEP {FRAME {z 1}}`}`,
  );
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.stream.camera?.position).toEqual([0, 0, 1]);
  const d = document(
    `${source('VERTEX')}\ncamerarule C\nrule C fps 1 {TRACKSTEP \\ TRACKSTEP}\nrule TRACKSTEP {FRAME {z 1}}`,
  );
  const at = evaluate(d.scene, { seed: 0, t: 1, rng: createMulberry32() });
  expect(at.ok).toBe(true);
  if (at.ok) expect(at.stream.camera?.position).toEqual([0, 0, 2]);
});

it('[EVAL-R027] BFS chains are ordered and repeat/depth limits remain effective', () => {
  const s = source(String.raw`MOVE \ MOVE \ MOVE`, 'bfs');
  expect(zs(s)).toEqual([1, 2, 3]);
  expect(run(s)).toEqual(run(s));
  expect(run(`maxiter 2\n${source(String.raw`\ 3*{} MOVE`)}`).ok).toBe(false);
  const d = document(`${source(String.raw`RECURSE \ MOVE`)}\nrule RECURSE {RECURSE}`);
  const r = evaluate(d.scene, { seed: 0, t: 0, rng: createMulberry32(), limits: { depth: 20 } });
  expect(r.ok).toBe(false);
});

it('[EVAL-R026] transfers orientation scale color and weight together', () => {
  const r = run(`${source(String.raw`TURN \ MOVE`)}\nrule TURN {ry 90 s 2 R .3 u .4 FRAME {z 1}}`);
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const v = r.stream.commands.find((c) => c.kind === 'vertex');
  expect(v?.kind).toBe('vertex');
  if (v?.kind !== 'vertex') return;
  expect(v.frame.position[0]).toBeCloseTo(4);
  expect(v.frame.position[2]).toBeCloseTo(0);
  expect(v.frame.scale).toBe(2);
  expect(v.frame.color[0]).toBe(0.3);
  expect(v.frame.weight[0]).toBe(0.4);
});

it('[EVAL-R027] BFS ordinary siblings retain queue order outside the chain subtree', () => {
  expect(
    zs(
      source('WRAP VERTEX', 'bfs') +
        String.raw`
rule WRAP {MOVE \ MOVE}`,
    ),
  ).toEqual([0, 1, 2]);
});

it('[IR-R037] rejects flags on transforms and MATERIAL and preserves false', () => {
  const json = JSON.stringify(document(source(String.raw`MOVE \ MOVE`)));
  expect(
    validateDocument(JSON.parse(json.replace('"continuation":true', '"continuation":false'))).ok,
  ).toBe(true);
  expect(
    validateDocument(JSON.parse(json.replace('"key":"z"', '"continuation":true,"key":"z"'))).ok,
  ).toBe(false);
});

it('[EVAL-R026] marked repeat targets carry each exit before the next transform', () => {
  expect(zs(source(String.raw`3*{} \ MOVE`))).toEqual([1, 2, 3]);
  expect(zs(source(String.raw`3*{z 1} \ MOVE`))).toEqual([2, 4, 6]);
  expect(zs(source('3*{} MOVE'))).toEqual([1, 1, 1]);
});

it('[EVAL-R027] pruned children publish their incoming frames in either mode', () => {
  for (const mode of ['dfs', 'bfs']) {
    const s = `minsize .1\n${source(String.raw`MOVE TINY {s .01} \ MOVE`, mode)}\nrule TINY {z 100 VERTEX}`;
    expect(zs(s)).toEqual([1]);
  }
});

it('[LANG-R027] rejects prefixed declarations', () => {
  for (const declaration of [
    'rule HELPER {}',
    'preset PRESET {}',
    'param float p = 1',
    'camerarule CAMERA',
  ])
    expect(parse(source(slash + declaration)).ok).toBe(false);
});

it('[EVAL-R026] inert track drawables and separate named track collection preserve context', () => {
  const s =
    source('VERTEX') +
    String.raw`
camerarule CAMERA
rule CAMERA fps 1 {TRACKSTEP LINETO {z 99} \ TRACKSTEP}
rule TRACKSTEP {FRAME {z 1}}`;
  const d = document(s);
  const r = evaluate(d.scene, { seed: 0, t: 1, rng: createMulberry32() });
  expect(r.ok).toBe(true);
  if (r.ok) expect(r.stream.camera?.position[2]).toBe(2);
});

it('[EVAL-R027] isosurface publication matches across DFS and BFS chains', () => {
  for (const mode of ['dfs', 'bfs'])
    expect(
      zs(
        `${source(String.raw`MOVE SPHERE \ MOVE`, mode)}\nisosurface SPHERE {xyz -1 1 2 function {1-x*x-y*y-z*z}}`,
      ),
    ).toEqual([1, 1]);
});

it('[EVAL-R026] compile and seek replay a continued camera track', () => {
  const s = `${source('VERTEX')}\ncamerarule CAMERA\nrule CAMERA fps 1 {TRACKSTEP \\ TRACKSTEP}\nrule TRACKSTEP {FRAME {z 1}}`;
  let eye: readonly number[] | undefined;
  const view = createModeler({
    backend: {
      resize() {},
      upload() {},
      render(f) {
        eye = f.cameraPosition?.slice();
      },
      isAvailable() {
        return true;
      },
      capturePixels: async () => new Uint8Array(),
      dispose() {},
    },
  });
  expect(view.compile(s).ok).toBe(true);
  const first = eye?.slice();
  view.seek(1);
  expect(eye).not.toEqual(first);
  view.seek(0);
  expect(eye).toEqual(first);
  view.dispose();
});

it('[EVAL-R027] seeded choices replay identically inside a BFS chain', () => {
  const s = `${source(String.raw`CHOICE \ CHOICE \ CHOICE`, 'bfs')}\nrule CHOICE {z 1 VERTEX} rule CHOICE {z 2 VERTEX}`;
  expect(run(s)).toEqual(run(s));
  expect(zs(s)).toHaveLength(3);
});
