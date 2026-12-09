import { describe, expect, it } from 'vitest';
import { type GeometryBuffers, buildGeometry } from '../../../src/geometry/index.js';
import {
  type CommandStream,
  type Frame,
  parseCommandStream,
  serializeCommandStream,
  validateDocument,
} from '../../../src/ir/index.js';
import { parse } from '../../../src/language/index.js';
import { snapshotGeometry } from '../../../src/render/validation.js';
import { stream, geometry } from '../geometry/linerule-helpers.js';
import { sampleDocument } from '../ir/helpers.js';

const frame: Frame = {
  position: [0, 0, 0],
  orientation: [0, 0, 0, 1],
  scale: 1,
  color: [0.6, 0.7, 0.8, 1],
  weight: [1, 2, 3, 4],
  bone: 0,
};
const build = (overrides: Partial<Frame> = {}) =>
  buildGeometry({ irVersion: 1, commands: [{ kind: 'ball', frame: { ...frame, ...overrides } }] });
const unwrap = (result: ReturnType<typeof buildGeometry>): GeometryBuffers => {
  if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
  return result.buffers;
};
describe('native BALL', () => {
  it('[LANG-R023] parses BALL case-insensitively and preserves explicit isosurface names', () => {
    for (const name of ['BALL', 'ball', 'BaLl']) {
      const result = parse(`startshape S\nrule S { ${name} { x 1 } }`);
      expect(result.ok).toBe(true);
      expect(stream(`startshape S\nrule S { ${name} }`).commands[0]?.kind).toBe('ball');
    }
    const collision = parse('startshape BALL\nrule BALL {}');
    expect(collision.ok).toBe(false);
    if (!collision.ok) expect(collision.diagnostics[0]?.code).toBe('LANG-E015');
    expect(
      stream(
        'startshape S\nisosurface BALL { xyz -1 1 4\nfunction { 1-x*x-y*y-z*z } }\nrule S { BALL }',
      ).commands[0]?.kind,
    ).toBe('isosurface');
    expect(
      stream(
        'startshape S\nisosurface SPHERE { xyz -1 1 4\nfunction { 1-x*x-y*y-z*z } }\nrule S { SPHERE }',
      ).commands[0]?.kind,
    ).toBe('isosurface');
  });
  it('[EVAL-R021] resolves BALL frames and traversal without changing the caller frame', () => {
    const source = 'startshape S\nrule S { x 2 BALL { y 1 s 0.5 R 0.8 } BALL }';
    const result = stream(source);
    expect(result.commands.map((c) => c.kind)).toEqual(['ball', 'ball']);
    expect(result.commands[0]).toMatchObject({
      frame: { position: [2, 1, 0], scale: 0.5, color: [0.8, 0, 0, 0] },
    });
    expect(result.commands[1]).toMatchObject({ frame: { position: [2, 0, 0], scale: 1 } });
    expect(
      stream(
        'startshape S\nlightrule L\ncamerarule C\nrule S { BALL }\nrule L { BALL LIGHT { R 1 } }\nrule C { BALL FRAME { z 5 } }',
      ).commands,
    ).toHaveLength(1);
    expect(stream('startshape S\nrule S { 3 * { x 1 } BALL }').commands).toHaveLength(3);
    for (const mode of ['bfs', 'dfs'])
      expect(stream(`evalmode ${mode}\n${source}`).commands).toEqual(result.commands);
  });
  it('[IR-R033] round-trips ball commands and rejects malformed frames', () => {
    const value: CommandStream = { irVersion: 1, commands: [{ kind: 'ball', frame }] };
    const result = parseCommandStream(serializeCommandStream(value));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value).toEqual(value);
    const invalid = JSON.parse(JSON.stringify(value));
    invalid.commands[0].frame.scale = 'bad';
    const bad = parseCommandStream(JSON.stringify(invalid));
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.diagnostics[0]?.code).toBe('IR-E002');
    const document = sampleDocument();
    const rule = document.scene.rules[0];
    if (!rule) throw Error('missing fixture rule');
    const collision = validateDocument({
      ...document,
      scene: { ...document.scene, rules: [{ ...rule, name: 'bAlL' }] },
    });
    expect(collision.ok).toBe(false);
    if (!collision.ok) expect(collision.diagnostics[0]?.code).toBe('IR-E002');
  });
  it('[GEO-R024] emits closed outward sphere triangles plus one native record in source order', () => {
    const data = unwrap(build());
    expect(data.positions.length / 12).toBe(960);
    expect(data.primitives).toEqual([
      {
        kind: 'ball',
        center: [0, 0, 0],
        radius: 1,
        color: frame.color,
        weight: frame.weight,
        bone: 0,
        firstTriangle: 0,
        triangleCount: 960,
      },
    ]);
    const edges = new Map<string, number>();
    const key = (i: number) =>
      Array.from(data.positions.slice(i * 4, i * 4 + 3))
        .map((v) => v.toFixed(6))
        .join(',');
    for (let i = 0; i < data.positions.length / 4; i += 3) {
      const a = Array.from(data.positions.slice(i * 4, i * 4 + 3));
      const b = Array.from(data.positions.slice((i + 1) * 4, (i + 1) * 4 + 3));
      const c = Array.from(data.positions.slice((i + 2) * 4, (i + 2) * 4 + 3));
      const u = b.map((v, j) => v - (a[j] ?? 0));
      const v = c.map((x, j) => x - (a[j] ?? 0));
      const cross = [
        (u[1] ?? 0) * (v[2] ?? 0) - (u[2] ?? 0) * (v[1] ?? 0),
        (u[2] ?? 0) * (v[0] ?? 0) - (u[0] ?? 0) * (v[2] ?? 0),
        (u[0] ?? 0) * (v[1] ?? 0) - (u[1] ?? 0) * (v[0] ?? 0),
      ];
      expect(Math.hypot(...cross)).toBeGreaterThan(1e-6);
      expect(cross.reduce((s, x, j) => s + x * (a[j] ?? 0), 0)).toBeGreaterThan(0);
      for (const [x, y] of [
        [i, i + 1],
        [i + 1, i + 2],
        [i + 2, i],
      ]) {
        const e = [key(x ?? 0), key(y ?? 0)].sort().join('|');
        edges.set(e, (edges.get(e) ?? 0) + 1);
      }
    }
    expect([...edges.values()].every((n) => n === 2)).toBe(true);
    const mixed = geometry(
      'startshape S\nrule S { VERTEX VERTEX { x 1 } VERTEX { y 1 } BALL BALL { x 3 } }',
    );
    expect(mixed.primitives?.map((p) => p.firstTriangle)).toEqual([1, 961]);
    expect(geometry('startshape S\nrule S { VERTEX }').primitives).toBeUndefined();
  });
  it('[GEO-R025] [GEO-R062] preserves transforms and attributes and rejects invalid BALL values', () => {
    const data = unwrap(
      build({ position: [2, 1, 3], scale: -0.5, bone: 3, orientation: [0, 0, 0, 2] }),
    );
    expect(data.primitives?.[0]).toMatchObject({ center: [2, 1, 3], radius: 0.5, bone: 3 });
    for (let i = 0; i < data.bones.length; i++) {
      expect(data.bones[i]).toBe(3);
      expect(data.colors.slice(i * 4, i * 4 + 4)).toEqual(new Float32Array(frame.color));
      expect(data.weights.slice(i * 4, i * 4 + 4)).toEqual(new Float32Array(frame.weight));
      const p = Array.from(data.positions.slice(i * 4, i * 4 + 3));
      expect(Math.hypot((p[0] ?? 0) - 2, (p[1] ?? 0) - 1, (p[2] ?? 0) - 3)).toBeCloseTo(0.5, 6);
    }
    expect(unwrap(build({ scale: 0 })).positions.length).toBe(0);
    for (const bad of [
      { scale: 1e40 },
      { scale: 1e-50 },
      { orientation: [0, 0, 0, 0] as const },
      { scale: 0, orientation: [0, 0, 0, 0] as const },
    ]) {
      const r = build(bad);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.diagnostics[0]?.code).toBe('GEO-E003');
    }
    for (const index of [32, 65535]) {
      const high = unwrap(build({ bone: index }));
      expect(high.primitives?.[0]?.bone).toBe(index);
      expect(high.bones.every((value) => value === index)).toBe(true);
    }
    const bone = build({ bone: 65536 });
    expect(bone.ok).toBe(false);
    if (!bone.ok) expect(bone.diagnostics[0]?.code).toBe('GEO-E004');
    const alignment = buildGeometry({
      irVersion: 1,
      commands: [
        { kind: 'vertex', frame },
        { kind: 'ball', frame },
      ],
    });
    expect(alignment.ok).toBe(false);
    if (!alignment.ok) expect(alignment.diagnostics[0]?.code).toBe('GEO-E001');
  });
  it('[RND-R052] snapshots primitive metadata and rejects invalid ranges without changing accepted geometry', () => {
    const input = unwrap(build());
    const accepted = snapshotGeometry(input, null);
    expect(accepted.primitives).toEqual(input.primitives);
    expect(accepted.primitives).not.toBe(input.primitives);
    expect(snapshotGeometry(input, accepted)).toBe(accepted);
    const record = structuredClone(input.primitives?.[0]);
    if (!record) throw Error('missing ball');
    for (const patch of [
      { radius: 0 },
      { radius: Number.NaN },
      { firstTriangle: 961 },
      { triangleCount: 961 },
      { bone: 65536 },
      { center: new Array(3) },
      { color: [0, undefined, 0, 1] },
    ])
      expect(() =>
        snapshotGeometry(
          { ...input, primitives: [{ ...record, ...patch }] } as unknown as GeometryBuffers,
          accepted,
        ),
      ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
    expect(() => snapshotGeometry({ ...input, primitives: new Array(1) }, accepted)).toThrowError(
      expect.objectContaining({ code: 'RND-E008' }),
    );
    expect(() =>
      snapshotGeometry({ ...input, primitives: [record, record] }, accepted),
    ).toThrowError(expect.objectContaining({ code: 'RND-E008' }));
    const changed = snapshotGeometry(
      { ...input, primitives: [{ ...record, radius: 0.9 }] },
      accepted,
    );
    expect(changed).not.toBe(accepted);
    const external = { ...record, center: [4, 5, 6] as [number, number, number], triangleCount: 1 };
    const isolated = snapshotGeometry({ ...input, primitives: [external] }, accepted);
    external.center[0] = 100;
    expect(isolated.primitives?.[0]?.center).toEqual([4, 5, 6]);
    expect(accepted.primitives?.[0]?.radius).toBe(1);
  });
});
