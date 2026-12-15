import { describe, expect, it } from 'vitest';

import { parseDocument } from '../../../src/ir/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function lower(source: string) {
  const parsed = parse(source);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error('parse failed');
  const result = lowerProgram(parsed.ast, source);
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.document.scene;
}

function lowerFail(source: string) {
  const parsed = parse(source);
  expect(parsed.ok).toBe(true);
  if (!parsed.ok) throw new Error('parse failed');
  const result = lowerProgram(parsed.ast, source);
  expect(result.ok).toBe(false);
  if (result.ok) throw new Error('expected lowering failure');
  return result.diagnostics[0]?.code;
}

describe('iteration lowering', () => {
  it('[IR-R025] resolves, rounds, and validates repeat counts and totals', () => {
    const scene = lower(`
      param int n = 5
      startshape S
      rule S { / $n * { x 1 } VERTEX  3 / 6 * [ y 1 ] VERTEX }
    `);
    const items = scene.rules[0]?.body.items ?? [];
    expect(items[0]).toMatchObject({ kind: 'repeat', iterations: 5, total: 5, includeZero: false });
    expect(items[1]).toMatchObject({ kind: 'repeat', iterations: 3, total: 6, includeZero: true });

    const rounded = lower('startshape S\nrule S { 2.6/4.4*{x 1} VERTEX }');
    expect(rounded.rules[0]?.body.items[0]).toMatchObject({
      kind: 'repeat',
      iterations: 3,
      total: 4,
    });

    expect(lowerFail('startshape S\nrule S { 1/0*{x 1} VERTEX }')).toBe('IR-E002');
    expect(lowerFail('startshape S\nrule S { -1*{x 1} VERTEX }')).toBe('IR-E002');
  });

  it('[IR-R012] preserves iterators and fps on rules', () => {
    const scene = lower(
      'param int rate = 30\nstartshape S\nrule S * path : spin 0.5 fps $rate { VERTEX }',
    );
    expect(scene.rules[0]).toMatchObject({
      iterators: [
        { name: 'path', mode: 'iterate' },
        { name: 'spin', mode: 'attach' },
      ],
      fps: 30,
      weight: 0.5,
    });
  });

  it('[IR-R014] maps fps and maxiter with the last occurrence winning', () => {
    const scene = lower(
      'param int rate = 30\nparam int limit = 5000\nfps 24\nfps $rate\nmaxiter $limit\nmaxiter 6000\nstartshape S\nrule S { }',
    );
    expect(scene.settings).toMatchObject({ fps: 30, maxiter: 6000 });
  });

  it('[IR-R015] preserves repeat transforms and bodies', () => {
    const scene = lower('startshape S\nrule S { 2/4*[rz 90] VERTEX{x 1} }');
    const item = scene.rules[0]?.body.items[0];
    expect(item).toMatchObject({ kind: 'repeat', iterations: 2, total: 4 });
    if (item?.kind !== 'repeat') throw new Error('expected repeat');
    expect(item.transforms[0]).toMatchObject({ kind: 'transform', key: 'rz' });
    expect(item.body.items[0]).toMatchObject({ kind: 'command', name: 'VERTEX' });
  });
});

it('[IR-R039] preserves explicit rigidchecks through JSON and leaves old scenes unchanged', () => {
  const base = 'startshape S\nrule S {}';
  const scene = lower(base);
  expect(scene.settings).not.toHaveProperty('rigidchecks');
  const roundTrip = (settings: unknown) =>
    parseDocument(JSON.stringify({ irVersion: 1, scene: { ...scene, settings } }));
  expect(roundTrip(scene.settings).ok).toBe(true);
  for (const mode of ['strict', 'relaxed']) {
    const { settings } = lower(
      `rigidchecks relaxed\nrigidchecks strict\nrigidchecks ${mode}\n${base}`,
    );
    expect(roundTrip(settings)).toMatchObject({
      ok: true,
      value: { scene: { settings: { rigidchecks: mode } } },
    });
  }
  for (const rigidchecks of ['off', null, 1]) {
    expect(roundTrip({ ...scene.settings, rigidchecks })).toMatchObject({
      ok: false,
      diagnostics: [{ code: 'IR-E002', path: 'scene.settings.rigidchecks' }],
    });
  }
});
