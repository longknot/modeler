import { expect, it } from 'vitest';
import { createModeler } from '../../../src/api/index.js';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import type { FontResources } from '../../../src/fonts/types.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { validateDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';
import { fakeBackend } from '../api/helpers.js';
const input =
  'duration 2\nstartshape MAIN\nrule MAIN { LINETO(P) { z 1 } }\nrule P { GLYPHS("local-font", "B") CAP }';
const rings = [
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ],
  [
    [0.2, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
    [0.8, 0.2],
  ],
] as const;
function document(source = input) {
  const p = parse(source);
  if (!p.ok) throw Error('parse');
  const l = lowerProgram(p.ast, source);
  if (!l.ok) throw Error('lower');
  return l.document;
}
const font: import('../../../src/fonts/types.js').FontResource = { outline: () => rings };
it('[LANG-R025] parses glyph arguments and preserves custom GLYPHS rules', () => {
  expect(parse(input).ok).toBe(true);
  expect(
    parse(input.replace('GLYPHS("local-font", "B")', 'GLYPHS("local-font", "B", .01)')).ok,
  ).toBe(true);
  expect(parse(input.replace('GLYPHS("local-font", "B")', 'GLYPHS("local-font", "B") {}')).ok).toBe(
    false,
  );
  for (const args of ['"f"', '"f", "B", 0', '"f", "B", -1', 'f, "B"'])
    expect(parse(input.replace('"local-font", "B"', args)).ok).toBe(false);
  expect(parse('startshape MAIN\nrule MAIN { GLYPHS }\nrule GLYPHS { VERTEX }').ok).toBe(true);
});
it('[IR-R035] preserves and validates glyph metadata', () => {
  const d = document();
  expect(validateDocument(d).ok).toBe(true);
  const cmd = d.scene.rules.find((r) => r.name === 'P')?.body.items[0];
  expect(cmd?.kind === 'command' ? cmd.glyphs : undefined).toEqual({
    font: 'local-font',
    text: 'B',
    tolerance: 0.002,
  });
  if (cmd?.kind !== 'command') throw Error('command');
  Object.assign(cmd, { glyphs: { font: 'local-font', text: 'B', tolerance: Number.NaN } });
  const result = validateDocument(d);
  expect(result.ok ? '' : result.diagnostics[0]?.code).toBe('IR-E003');
});
it('[API-R024] reports missing and failing resources as diagnostics', () => {
  for (const fonts of [
    {},
    {
      'local-font': {
        outline() {
          throw Error('bad');
        },
      },
    },
    {
      'local-font': {
        outline: () => [
          [
            [Number.NaN, 0],
            [1, 0],
            [1, 1],
          ],
        ],
      },
    },
  ] satisfies FontResources[]) {
    const view = createModeler({ backend: fakeBackend(), fonts });
    const r = view.compile(input);
    expect(r.ok).toBe(false);
    expect(r.diagnostics[0]?.code).toBe('GEO-E005');
    view.dispose();
  }
});
it('[API-R024] snapshots bindings across seek until the next compile', () => {
  const fonts = { 'local-font': font };
  const backend = fakeBackend();
  const view = createModeler({ backend, fonts });
  expect(view.compile(input).ok).toBe(true);
  fonts['local-font'] = { outline: () => [] };
  view.seek(1);
  expect(backend.state.uploads.at(-1)?.positions.length).toBeGreaterThan(0);
  expect(view.compile(input).ok).toBe(true);
  expect(backend.state.uploads.at(-1)?.positions.length).toBe(0);
  view.dispose();
});
it('[EVAL-R023] emits deterministic compound holes and accepts empty output', () => {
  const scene = document().scene;
  const opts = { seed: 0, t: 0, rng: createMulberry32(), fonts: { 'local-font': font } };
  const a = evaluate(scene, opts);
  const b = evaluate(scene, opts);
  expect(a).toEqual(b);
  if (!a.ok) throw Error('eval');
  expect(a.stream.lineProfiles?.P?.contours?.length).toBe(2);
  expect(buildGeometry(a.stream).ok).toBe(true);
  const empty = evaluate(scene, { ...opts, fonts: { 'local-font': { outline: () => [] } } });
  expect(empty.ok).toBe(true);
  if (empty.ok) {
    const built = buildGeometry(empty.stream);
    expect(built.ok ? built.buffers.positions.length : -1).toBe(0);
  }
});
it('[EVAL-R023] rejects invalid scopes and is inert outside profiles', () => {
  const view = createModeler({ backend: fakeBackend(), fonts: { 'local-font': font } });
  for (const body of [
    'VERTEX GLYPHS("local-font", "B")',
    'CONTOUR { GLYPHS("local-font", "B") }',
    'GLYPHS("local-font", "B") CLOSE',
  ])
    expect(view.compile(input.replace('GLYPHS("local-font", "B") CAP', body)).ok).toBe(false);
  expect(view.compile('startshape MAIN\nrule MAIN { GLYPHS("missing", "B") }').ok).toBe(true);
  view.dispose();
});

it('[EVAL-R023] applies frame attributes and outward normals, normalizes NFC', () => {
  let seen = '';
  const resource = {
    outline(text: string) {
      seen = text;
      return rings;
    },
  };
  const original = input.replace(
    'GLYPHS("local-font", "B")',
    'x 2 R .3 u .2 GLYPHS("local-font", "é")',
  );
  const result = evaluate(document(original).scene, {
    seed: 0,
    t: 0,
    rng: createMulberry32(),
    fonts: { 'local-font': resource },
  });
  expect(seen).toBe('é');
  if (!result.ok) throw Error('eval');
  const point = result.stream.lineProfiles?.P?.contours?.[0]?.points[0];
  expect(point?.position).toEqual([2, 0, 0]);
  expect(point?.color[0]).toBeCloseTo(0.3);
  expect(point?.weight[0]).toBeCloseTo(0.2);
  expect(point?.normal[0]).toBeLessThan(0);
  expect(point?.normal[1]).toBeLessThan(0);
  expect(point?.normal[2]).toBe(0);
});
it('[API-R024] snapshots the resource map for a direct evaluation call', () => {
  const fonts: Record<string, typeof font> = { 'local-font': font };
  fonts['local-font'] = {
    outline() {
      fonts['local-font'] = { outline: () => [] };
      return rings;
    },
  };
  const scene = document(
    input.replace(
      'GLYPHS("local-font", "B")',
      'GLYPHS("local-font", "B") GLYPHS("local-font", "B")',
    ),
  ).scene;
  const result = evaluate(scene, { seed: 0, t: 0, rng: createMulberry32(), fonts });
  expect(result.ok ? result.stream.lineProfiles?.P?.contours?.length : 0).toBe(4);
});
