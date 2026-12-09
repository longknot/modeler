import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { loadFont } from '../../../src/fonts/index.js';
const fixture = () =>
  Uint8Array.from(readFileSync(new URL('../../fixtures/fonts/profile.otf', import.meta.url)))
    .buffer;
it('[GEO-R029] loads portable CFF outlines with holes, curves and space advances', () => {
  const bytes = fixture();
  const r = loadFont(bytes);
  expect(r.ok).toBe(true);
  if (!r.ok) throw Error('load');
  const b = r.font.outline('B', 0.002);
  expect(b.length).toBe(3);
  const coarse = r.font.outline('Q', 0.05);
  const fine = r.font.outline('Q', 0.001);
  expect(fine[0]?.length).toBeGreaterThan(coarse[0]?.length ?? 0);
  expect(r.font.outline(' ', 0.002)).toEqual([]);
  expect(r.font.outline(' B', 0.002)[0]?.[0]?.[0]).toBeCloseTo((b[0]?.[0]?.[0] ?? 0) + 0.5);
  new Uint8Array(bytes).fill(0);
  expect(r.font.outline('B', 0.002)).toEqual(b);
  expect(() => r.font.outline('Z', 0.002)).toThrow('Missing glyph');
  expect(() => r.font.outline('\n', 0.002)).toThrow();
  expect(() => r.font.outline('B'.repeat(129), 0.002)).toThrow();
});
it('[GEO-R029] rejects invalid headers and out-of-bounds SFNT tables as values', () => {
  for (const bytes of [
    new ArrayBuffer(0),
    new ArrayBuffer(17 * 1024 * 1024),
    new TextEncoder().encode('wOF2fakefontdata').buffer,
  ])
    expect(loadFont(bytes).ok).toBe(false);
  const bad = fixture();
  new DataView(bad).setUint32(20, 0xffffffff);
  expect(loadFont(bad).ok).toBe(false);
});

it('[GEO-R029] flattens quadratic and cubic curves with bounded subdivision', async () => {
  const { flattenPath } = await import('../../../src/fonts/flatten.js');
  for (const [cmds, coords] of [
    [
      ['M', 'Q', 'L', 'Z'],
      [0, 0, 500, 1000, 1000, 0, 0, 0],
    ],
    [
      ['M', 'C', 'L', 'Z'],
      [0, 0, 0, 1000, 1000, 1000, 1000, 0, 0, 0],
    ],
  ] as const) {
    const coarse = flattenPath(cmds, coords, 1000, 0, 0.05)[0] ?? [];
    const fine = flattenPath(cmds, coords, 1000, 0, 0.001)[0] ?? [];
    expect(fine.length).toBeGreaterThan(coarse.length);
    expect(() => flattenPath(cmds, coords, 1000, 0, 1e-20)).toThrow('subdivision');
  }
});

it('[GEO-R029] [EVAL-R023] sweeps a real CFF B with two hollow caps', async () => {
  const { createModeler } = await import('../../../src/api/index.js');
  const { fakeBackend } = await import('../api/helpers.js');
  const loaded = loadFont(fixture());
  if (!loaded.ok) throw Error('load');
  const backend = fakeBackend();
  const view = createModeler({ backend, fonts: { f: loaded.font } });
  const source =
    'startshape MAIN\nrule MAIN { LINETO(P) { z 1 } }\nrule P { GLYPHS("f", "B") CAP }';
  expect(view.compile(source).ok).toBe(true);
  const mesh = backend.state.uploads.at(-1);
  if (!mesh) throw Error('mesh');
  expect(mesh.positions.length / 12).toBe(52);
  let volume = 0;
  for (let i = 0; i < mesh.positions.length; i += 12) {
    const [ax, ay, az, bx, by, bz, cx, cy, cz] = [0, 1, 2, 4, 5, 6, 8, 9, 10].map(
      (j) => mesh.positions[i + j] ?? Number.NaN,
    ) as [number, number, number, number, number, number, number, number, number];
    volume += (ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)) / 6;
  }
  expect(volume).toBeCloseTo(0.55);
  view.dispose();
});
