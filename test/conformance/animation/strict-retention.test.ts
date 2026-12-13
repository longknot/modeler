import { readFileSync } from 'node:fs';
import { afterEach, expect, it, vi } from 'vitest';
import * as evaluator from '../../../src/evaluator/index.js';
import { EvaluationRecording } from '../../../src/evaluator/recording.js';
import * as geometry from '../../../src/geometry/index.js';
import type { GeometryBuffers } from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import { fakeBackend } from '../api/helpers.js';
import { ManualScheduler, expectReference, posed, reference } from './retained-helpers.js';

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error('missing accepted output');
  return value;
}

const ASTER = readFileSync(
  new URL('../../fixtures/models/aster-rigid.mdg', import.meta.url),
  'utf8',
);
const MOTION = 'rule MOVE fps 1 {FRAME {} FRAME {x .3 ry 25}}';
const TRI = 'rule TRI {VERTEX {} VERTEX {x .3} VERTEX {y .2}}';
afterEach(() => vi.restoreAllMocks());

it('[ANIM-R047] retains Aster taper, twist and 373 BALLs as one moving assembly', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(ASTER)).toMatchObject({ ok: true });
  const mesh = backend.state.uploads[0];
  expect(mesh?.positions.length).toBe(1501056 * 4);
  expect(new Set(mesh?.bones)).toEqual(new Set([1]));
  const builds = vi.spyOn(geometry, 'buildGeometry');
  const evaluations = vi.spyOn(evaluator, 'evaluate');
  const recordings = vi.spyOn(evaluator, 'evaluateForAnimation');
  for (const t of [0.2, 4, 12, 0.2]) view.seek(t);
  expect(builds).not.toHaveBeenCalled();
  expect(evaluations).not.toHaveBeenCalled();
  expect(recordings).not.toHaveBeenCalled();
  expect(backend.state.uploads).toHaveLength(1);
  expect(backend.state.renders.at(-1)?.bones).toHaveLength(2);
  view.dispose();
});

it('[ANIM-R047] preserves distinct connected hierarchical bone poses with baked tapered meshes', () => {
  const source = `startshape S\nduration 3\nrule S : MOVE {ARM {} ARM {x .5}}\nrule ARM : MOVE {MOVETO {} LINETO(P) {z .3 s .5 rz 25}}\nrule P {4*{rz 90} VERTEX {x .1} CLOSE CAP}\n${MOTION}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const mesh = backend.state.uploads[0];
  if (!mesh) throw Error('missing mesh');
  for (const t of [0.2, 0.75, 0]) {
    view.seek(t);
    expectReference(posed(mesh, required(backend.state.renders.at(-1))), reference(source, t));
  }
  expect(backend.state.uploads).toHaveLength(1);
  expect(backend.state.renders.at(-1)?.bones).toHaveLength(3);
  view.dispose();
});

it('[ANIM-R046] diagnoses unsupported rigid shape changes instead of silently rebuilding', () => {
  const source = `startshape S\nduration 2\nrule S : CHANGE {TRI {}}\nrule CHANGE fps 1 {FRAME {} FRAME {R .5}}\n${TRI}`;
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source)).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
  expect(backend.state.uploads).toHaveLength(0);
  expect(view.compile(source.replace('rule S : CHANGE {', 'rule S : CHANGE dynamic {')).ok).toBe(
    true,
  );
  view.seek(0.5);
  expect(backend.state.uploads).toHaveLength(2);
  view.dispose();
});

const MIXED = `startshape S\nduration 2\nlinerule P\nrule S {FIXED {} CHANGING {x 1}}\nrule FIXED : MOVE {TRI {}}\nrule CHANGING dynamic {MOVETO {} LINETO(P) {z .4}}\nrule P : SCALE {4*{rz 90} VERTEX {x .1} CLOSE CAP}\nrule SCALE fps 1 {FRAME {} FRAME {s 2}}\n${MOTION}\n${TRI}`;
it('[ANIM-R048] [ANIM-R049] [API-R037] retains rigid partitions while dynamic geometry changes deterministically', () => {
  const backend = fakeBackend();
  const submissions: (readonly GeometryBuffers[])[] = [];
  backend.uploadParts = (parts) => {
    submissions.push(parts);
  };
  const view = createModeler({ backend });
  expect(view.compile(MIXED).ok).toBe(true);
  const initial = submissions[0];
  expect(initial?.length).toBeGreaterThan(1);
  const fixed = initial?.[0];
  if (!fixed) throw Error('missing rigid partition');
  const positions = fixed.positions;
  for (const t of [0.5, 0.1, 0.5]) {
    Object.defineProperty(fixed, 'positions', {
      configurable: true,
      get() {
        throw Error('rigid mesh scan');
      },
    });
    view.seek(t);
    Object.defineProperty(fixed, 'positions', { configurable: true, value: positions });
    const parts = required(submissions.at(-1));
    expect(parts[0]).toBe(fixed);
    const merged = geometry.joinGeometry(parts);
    expectReference(posed(merged, required(backend.state.renders.at(-1))), reference(MIXED, t));
  }
  expect(backend.state.uploads).toHaveLength(0);
  expect(view.exportSTL().byteLength).toBeGreaterThan(84);
  view.dispose();
});
it('[ANIM-R049] [API-R037] rejects mixed geometry on a backend without partition submission', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(MIXED)).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E006' }] });
  expect(backend.state.uploads).toHaveLength(0);
  expect(backend.state.renders).toHaveLength(0);
  view.dispose();
});

it('[ANIM-R046] retains numeric guards and diagnoses ill-conditioned rigid construction', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const text = `startshape S\nduration 2\nrule S : MOVE {TRI {x 1e16 x -1e16}}\n${MOTION}\n${TRI}`;
  expect(view.compile(text)).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
  expect(backend.state.uploads).toHaveLength(0);
  expect(view.compile(text.replace('rule S : MOVE {', 'rule S : MOVE dynamic {')).ok).toBe(true);
  view.dispose();
});

it('[ANIM-R048] [ANIM-R049] handles initially empty dynamic output without rebuilding rigid parts', () => {
  const text = `minsize .01\n${MIXED.replace('rule CHANGING dynamic {MOVETO {} LINETO(P) {z .4}}', 'rule CHANGING : GROW dynamic {BODY {}}\nrule BODY {MOVETO {} LINETO(P) {z .4}}').replace(MOTION, `${MOTION}\nrule GROW fps 1 {FRAME {s .001} FRAME {s 1000}}`)}`;
  const unsupported = createModeler({ backend: fakeBackend() });
  expect(unsupported.compile(text)).toMatchObject({
    ok: false,
    diagnostics: [{ code: 'ANIM-E006' }],
  });
  unsupported.dispose();
  const backend = fakeBackend();
  const states: (readonly GeometryBuffers[])[] = [];
  backend.uploadParts = (parts) => states.push(parts);
  const view = createModeler({ backend });
  expect(view.compile(text).ok).toBe(true);
  const initial = required(states[0]);
  expect(initial.at(-1)?.bones.length).toBe(0);
  view.seek(0.5);
  expect(states.at(-1)?.[0]).toBe(initial[0]);
  expect(states.at(-1)?.at(-1)?.bones.length).toBeGreaterThan(0);
  view.seek(0);
  expect(states.at(-1)?.at(-1)?.bones.length).toBe(0);
  view.dispose();
});

it('[ANIM-R049] rolls back a rejected dynamic submission without changing pose or progress', () => {
  const backend = fakeBackend();
  let reject = false;
  let accepted: readonly GeometryBuffers[] = [];
  backend.uploadParts = (parts) => {
    if (reject) {
      reject = false;
      throw Error('rejected dynamic update');
    }
    accepted = parts;
  };
  const view = createModeler({ backend });
  expect(view.compile(MIXED).ok).toBe(true);
  const before = accepted;
  const frame = backend.state.renders.at(-1);
  const times: number[] = [];
  view.onProgress((time) => times.push(time));
  reject = true;
  expect(() => view.seek(0.5)).toThrow('rejected dynamic update');
  expect(accepted).toBe(before);
  expect(backend.state.renders.at(-1)).toEqual(frame);
  expect(times).toEqual([]);
  view.seek(0);
  expect(times).toEqual([]);
  view.seek(0.1);
  expect(times.at(-1)).toBe(0.1);
  expect(accepted[0]).toBe(before[0]);
  view.dispose();
});

it('[ANIM-R046] [ANIM-R048] rejects rigid membership depending on dynamic pruning or shared selectors at compile', () => {
  const cases = [
    'rule SCENE {FIXED{} CHANGING{}} rule FIXED {BALL{x2}} rule CHANGING : GROW dynamic {PIECE{}} rule PIECE rigid {BALL{}}',
    'selector PICK sequential\nrule SCENE {CHANGING{} PICK{}} rule CHANGING : GROW dynamic {MAYBE{}} rule MAYBE {PICK{}} rule PICK {BALL{}} rule PICK {BALL{x2}}',
    'rule SCENE {CHANGING{} FIXED{}} rule CHANGING dynamic {BALL{x2}} rule FIXED : GROW {PIECE{}} rule PIECE {BALL{}}',
  ];
  for (const body of cases)
    for (const frames of ['FRAME {} FRAME {s .001}', 'FRAME {s .001} FRAME {s 1000}']) {
      const backend = fakeBackend();
      backend.uploadParts = () => {};
      const view = createModeler({ backend });
      expect(
        view.compile(
          `startshape SCENE\nminsize .1\nduration 2\n${body} rule GROW fps 1 {${frames}}`,
        ),
      ).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
      expect(backend.state.renders).toHaveLength(0);
      view.dispose();
    }
});

it('[ANIM-R048] rejects empty dynamic boundaries splitting connected capped paths or triangles', () => {
  for (const commands of [
    'MOVETO {} LINETO {z .4} NOTHING {} LINETO {z .4}',
    'VERTEX {} NOTHING {} VERTEX {x .1} VERTEX {y .1}',
  ]) {
    const backend = fakeBackend();
    backend.uploadParts = () => {};
    const view = createModeler({ backend });
    expect(
      view.compile(
        `startshape SCENE\nduration 2\nlinerule PROFILE\nrule SCENE {${commands}} rule NOTHING dynamic {} rule PROFILE {4*{rz 90} VERTEX {x .1} CLOSE CAP}`,
      ),
    ).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
    view.dispose();
  }
});

it('[ANIM-R046] preserves extent-aware precision guards for grouped primitives', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(
    view.compile(`startshape SCENE\nduration 2\nrule SCENE : MOVE { BALL {s 1000} } ${MOTION}`),
  ).toMatchObject({ ok: false, diagnostics: [{ code: 'ANIM-E005' }] });
  view.dispose();
});

it('[ANIM-R048] preserves dynamic ownership for synthetic additive line endpoints', () => {
  const source = 'startshape SCENE\nduration 2\nrule SCENE dynamic { ALINETO {z .4} }';
  const backend = fakeBackend();
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  view.seek(0.5);
  expectReference(
    posed(required(backend.state.uploads.at(-1)), required(backend.state.renders.at(-1))),
    reference(source, 0.5),
  );
  view.dispose();
});

it('[ANIM-R048] preserves reference order and rigid identities in breadth-first mixed evaluation', () => {
  const source = `evalmode bfs\n${MIXED}`;
  const backend = fakeBackend();
  let parts: readonly GeometryBuffers[] = [];
  backend.uploadParts = (value) => {
    parts = value;
  };
  const view = createModeler({ backend });
  expect(view.compile(source).ok).toBe(true);
  const rigid = required(parts.find((part) => part.bones.length === 3));
  expect(rigid).toBeDefined();
  for (const time of [0.5, 0.1, 0.5]) {
    view.seek(time);
    expect(parts).toContain(rigid);
    expectReference(
      posed(geometry.joinGeometry(parts), required(backend.state.renders.at(-1))),
      reference(source, time),
    );
  }
  view.dispose();
});

it.each(['evaluation', 'geometry'] as const)(
  '[ANIM-R049] preserves accepted pose and pauses on a coded dynamic %s failure',
  (kind) => {
    const backend = fakeBackend();
    let accepted: readonly GeometryBuffers[] = [];
    backend.uploadParts = (value) => {
      accepted = value;
    };
    const scheduler = new ManualScheduler();
    const view = createModeler({ backend, scheduler });
    expect(view.compile(MIXED).ok).toBe(true);
    const before = accepted;
    const frame = backend.state.renders.at(-1);
    const progress: number[] = [];
    view.onProgress((time) => progress.push(time));
    if (kind === 'evaluation')
      vi.spyOn(evaluator, 'evaluateForAnimation').mockReturnValueOnce({
        result: {
          ok: false,
          stream: null,
          diagnostics: [{ code: 'EVAL-E003', message: 'test limit' }],
        },
        recording: new EvaluationRecording(),
      });
    else
      vi.spyOn(geometry, 'buildGeometry').mockReturnValueOnce({
        ok: false,
        buffers: null,
        diagnostics: [{ code: 'GEO-E004', message: 'test geometry' }],
      });
    view.play();
    expect(() => scheduler.advance(500)).toThrow(
      expect.objectContaining({ code: kind === 'evaluation' ? 'EVAL-E003' : 'GEO-E004' }),
    );
    expect(accepted).toBe(before);
    expect(backend.state.renders.at(-1)).toEqual(frame);
    expect(progress).toEqual([]);
    scheduler.advance(500);
    expect(progress).toEqual([]);
    vi.restoreAllMocks();
    view.play();
    scheduler.advance(100);
    expect(progress).toEqual([0.1]);
    view.dispose();
  },
);

it('[ANIM-R048] ignores geometry mode annotations on collected tracks', () => {
  const backend = fakeBackend();
  const view = createModeler({ backend });
  const source =
    'startshape SCENE\nduration 2\nrule SCENE : MOVE {BALL {}}\nrule MOVE fps 1 dynamic {FRAME {} FRAME {x .3}}';
  expect(view.compile(source).ok).toBe(true);
  view.seek(0.5);
  expectReference(
    posed(required(backend.state.uploads[0]), required(backend.state.renders.at(-1))),
    reference(source, 0.5),
  );
  expect(backend.state.uploads).toHaveLength(1);
  view.dispose();
});
