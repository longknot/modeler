import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { rootFrame } from '../../../src/evaluator/frame.js';
import * as evaluator from '../../../src/evaluator/index.js';
import { BONE_CAP, buildGeometry } from '../../../src/geometry/index.js';
import * as geometry from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import { boneCapacity, packedBones, storageBoneCapacity } from '../../../src/render/bones.js';
import { fakeBackend } from '../api/helpers.js';
import { withDynamicRoot } from './retained-helpers.js';
import { expectReference, posed, reference } from './retained-helpers.js';

const source = (count: number) =>
  `startshape S\nduration 1\nmaxiter 1000\nrule S {${count}*{x .01} OBJECT {}}\nrule OBJECT : T {VERTEX {} VERTEX {x .1} VERTEX {y .1}}\nrule T fps 1 {FRAME {} FRAME {rz 90}}`;
function backend(capacity?: number) {
  const b = fakeBackend();
  return capacity === undefined
    ? b
    : {
        ...b,
        getCapabilities: () => ({
          contractVersion: 1 as const,
          technology: 'custom' as const,
          mode: 'custom' as const,
          supportedFeatures: [],
          enabledFeatures: [],
          maxBones: capacity,
        }),
      };
}
it('[GEO-R062] preserves the full Uint16 index range before conversion', () => {
  expect(BONE_CAP).toBe(65536);
  for (const n of [31, 32, 255, 65535, 65536, -1, 1.5]) {
    const r = buildGeometry({
      irVersion: 1,
      commands: [{ kind: 'vertex', frame: { ...rootFrame(), bone: n } }],
    });
    expect(r.ok).toBe(Number.isInteger(n) && n >= 0 && n < 65536);
    if (r.ok) expect(r.buffers.bones[0]).toBe(n);
    else expect(r.diagnostics[0]?.code).toBe('GEO-E004');
  }
});
it('[RND-R121] validates advertised capacities and defaults undescribed backends to32', () => {
  expect(boneCapacity()).toBe(32);
  expect(boneCapacity({ maxBones: 257 })).toBe(257);
  for (const maxBones of [0, 65537, 1.5, Number.NaN, Number.POSITIVE_INFINITY, null])
    expect(() => boneCapacity({ maxBones } as never)).toThrow(
      expect.objectContaining({ code: 'RND-E008' }),
    );
});
it('[RND-R121] packs matrices with zero padding through a previous high-water range', () => {
  const m = new Float32Array(16);
  m[12] = 7;
  const grown = packedBones([m, m], 3);
  expect(grown.length).toBe(48);
  expect(grown[28]).toBe(7);
  const shrunk = packedBones([m], 3);
  expect(shrunk.slice(16).every((v) => v === 0)).toBe(true);
  expect(packedBones(undefined, 1).every((v) => v === 0)).toBe(true);
});
it('[ANIM-R041] retains256 assemblies using advertised capacity and performs no mesh work', () => {
  const b = backend(257);
  const view = createModeler({ backend: b });
  const text = source(256);
  expect(view.compile(text).ok).toBe(true);
  const buffers = b.state.uploads[0];
  if (!buffers) throw Error('mesh');
  expect(new Set(buffers.bones).size).toBe(256);
  const oracle = reference(text, 0.375);
  const evaluate = vi.spyOn(evaluator, 'evaluate');
  const build = vi.spyOn(geometry, 'buildGeometry');
  try {
    view.seek(0.375);
    expect(evaluate).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    const f = b.state.renders.at(-1);
    if (!f) throw Error('frame');
    expect(f.bones).toHaveLength(257);
    expectReference(posed(buffers, f), oracle);
    expect(b.state.uploads).toHaveLength(1);
  } finally {
    vi.restoreAllMocks();
    view.dispose();
  }
});
it('[ANIM-R041] falls back above actual capacity and preserves the unknown-custom default', () => {
  for (const [cap, count, retained] of [
    [5, 4, true],
    [5, 5, false],
    [undefined, 32, false],
  ] as const) {
    const b = backend(cap);
    const view = createModeler({ backend: b });
    const text = source(count);
    expect(view.compile(retained ? text : withDynamicRoot(text)).ok).toBe(true);
    view.seek(0.375);
    if (retained) expect(b.state.uploads).toHaveLength(1);
    else {
      expect(b.state.uploads.at(-1)).toEqual(reference(text, 0.375));
      expect(new Set(b.state.uploads[0]?.bones)).toEqual(new Set([0]));
    }
    view.dispose();
  }
});

it('[ANIM-R041] the public256-tile profile demo retains all bindings and matches evaluated normals', () => {
  const text = readFileSync(
    new URL('../../fixtures/models/anim-bone-table-256.mdg', import.meta.url),
    'utf8',
  );
  const b = backend(65536);
  const view = createModeler({ backend: b });
  expect(view.compile(text).ok).toBe(true);
  expect(new Set(b.state.uploads[0]?.bones).size).toBe(256);
  view.seek(1.25);
  expect(b.state.uploads).toHaveLength(1);
  expect(b.state.renders.at(-1)?.bones).toHaveLength(257);
  const mesh = b.state.uploads[0];
  const pose = b.state.renders.at(-1);
  if (!mesh || !pose) throw Error('missing submitted mesh/pose');
  expectReference(posed(mesh, pose), reference(text, 1.25));
  view.dispose();
});

it('[RND-R121] rejects malformed custom capacity as API-E004 and clears compiled state', () => {
  let capacity = 257;
  const initial = backend(257);
  const caps = initial.getCapabilities?.();
  if (!caps) throw Error('missing capacity');
  const b = { ...initial, getCapabilities: () => ({ ...caps, maxBones: capacity }) };
  const view = createModeler({ backend: b });
  expect(view.compile(source(1)).ok).toBe(true);
  const uploads = b.state.uploads.length;
  const renders = b.state.renders.length;
  capacity = Number.NaN;
  expect(() => view.compile(source(1))).toThrowError(expect.objectContaining({ code: 'API-E004' }));
  expect(b.state.uploads).toHaveLength(uploads);
  view.seek(0.5);
  expect(b.state.renders).toHaveLength(renders);
  view.dispose();
});

it('[RND-R121] derives storage capacity from both actual device byte limits', () => {
  expect(storageBoneCapacity({ maxBufferSize: 640, maxStorageBufferBindingSize: 1280 })).toBe(10);
  expect(storageBoneCapacity({ maxBufferSize: 1280, maxStorageBufferBindingSize: 640 })).toBe(10);
  expect(storageBoneCapacity({ maxBufferSize: 1280, maxStorageBufferBindingSize: 640 }, 128)).toBe(
    5,
  );
  expect(
    storageBoneCapacity({ maxBufferSize: 2 ** 30, maxStorageBufferBindingSize: 2 ** 30 }),
  ).toBe(65536);
  expect(() =>
    storageBoneCapacity({ maxBufferSize: 63, maxStorageBufferBindingSize: 640 }),
  ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
});
