import { describe, expect, it, vi } from 'vitest';
import { bakePose } from '../../../src/animation/bake.js';
import * as builder from '../../../src/geometry/index.js';
import { type BallPrimitive, type GeometryBuffers, createModeler } from '../../../src/index.js';
import { expectReference, posed } from '../animation/retained-helpers.js';
import { fakeBackend } from '../api/helpers.js';
import { geometry } from '../geometry/linerule-helpers.js';
const SOURCE =
  'startshape S\nduration 2\nfps 1\nrule S : MOVE { BALL { R 0.7 } }\nrule MOVE { FRAME {} FRAME { x 2 y 1 s 2 ry 90 } }';
describe('BALL API, animation and export', () => {
  it('[ANIM-R028] retains BALL geometry and matches reference poses and binding metadata', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);
    const mesh = backend.state.uploads[0] as GeometryBuffers;
    const ball: BallPrimitive | undefined = mesh.primitives?.[0];
    expect(ball?.bone).toBeGreaterThan(0);
    const times = [0, 0.25, 0.5, 1, 1.5];
    const references = times.map((t) => geometry(SOURCE, t));
    const spy = vi.spyOn(builder, 'buildGeometry');
    try {
      for (const [i, t] of times.entries()) {
        view.seek(t);
        const frame = backend.state.renders.at(-1);
        if (!frame) throw Error('missing pose');
        expectReference(posed(mesh, frame), references[i] as GeometryBuffers);
      }
      expect(backend.state.uploads).toHaveLength(1);
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
      view.dispose();
    }
  });
  it('[ANIM-R028] falls back to evaluated geometry for scale tracks crossing zero', () => {
    const source = SOURCE.replace('s 2', 's -2').replace(
      'rule S : MOVE {',
      'rule S : MOVE dynamic {',
    );
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(source).ok).toBe(true);
    view.seek(0.75);
    const mesh = backend.state.uploads.at(-1);
    if (!mesh) throw Error('missing evaluated mesh');
    expect(backend.state.uploads.length).toBeGreaterThan(1);
    expect(mesh.primitives?.[0]?.bone).toBe(0);
    expectReference(mesh, geometry(source, 0.75));
    view.dispose();
  });
  it('[EXP-R008] exports fallback triangles once and bakes animated poses without stale records', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile(SOURCE).ok).toBe(true);
    view.seek(0.5);
    const first = view.exportSTL();
    expect(new DataView(first.buffer, first.byteOffset, first.byteLength).getUint32(80, true)).toBe(
      960,
    );
    view.seek(0);
    expect(view.exportSTL()).not.toEqual(first);
    view.seek(0.5);
    expect(view.exportSTL()).toEqual(first);
    const mesh = backend.state.uploads[0] as GeometryBuffers;
    const pose = backend.state.renders.at(-1)?.bones;
    if (!pose) throw Error('missing pose');
    expect(bakePose(mesh, pose).primitives).toBeUndefined();
    view.dispose();
  });
  it('[API-R023] delivers native records and deterministic seek while isolating recompiles', () => {
    const backend = fakeBackend();
    const view = createModeler({ backend });
    expect(view.compile('startshape S\nrule S { BALL { x 1 s 0.5 } }').ok).toBe(true);
    const first = backend.state.uploads[0] as GeometryBuffers;
    expect(first.primitives?.[0]?.radius).toBe(0.5);
    expect(first.positions.length / 12).toBe(960);
    view.seek(0.5);
    expect(backend.state.uploads.at(-1)).toBe(first);
    expect(view.compile('startshape S\nrule S { BALL { x 2 } }').ok).toBe(true);
    expect(backend.state.uploads.at(-1)?.primitives?.[0]?.center).toEqual([2, 0, 0]);
    expect(first.primitives?.[0]?.center).toEqual([1, 0, 0]);
    expect(view.compile('startshape S\nrule S { BALL { s 1e40 } }').ok).toBe(false);
    expect(() => view.exportSTL()).toThrow();
    view.dispose();
  });
});
