import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createMulberry32 } from '../../../src/api/rng.js';
import { evaluate } from '../../../src/evaluator/index.js';
import { loadFont } from '../../../src/fonts/index.js';
import type { FontResources } from '../../../src/fonts/types.js';
import { buildGeometry } from '../../../src/geometry/index.js';
import { createModeler } from '../../../src/index.js';
import { lowerProgram, parse } from '../../../src/language/index.js';

function document(s: string) {
  const p = parse(s);
  if (!p.ok) throw Error(JSON.stringify(p.diagnostics));
  const l = lowerProgram(p.ast, s);
  if (!l.ok) throw Error(JSON.stringify(l.diagnostics));
  return l.document;
}

function run(s: string, fonts?: FontResources) {
  return evaluate(document(s).scene, {
    seed: 0,
    t: 0,
    rng: createMulberry32(),
    ...(fonts ? { fonts } : {}),
  });
}

it('[GEO-R030] frozen font fixture and seek', () => {
  const base = new URL('../../fixtures/regression-public/', import.meta.url);
  const font = loadFont(
    Uint8Array.from(readFileSync(new URL('fonts/open-sans/OpenSans-Bold.ttf', base))).buffer,
  );
  if (!font.ok) throw Error('Font');
  const s = readFileSync(new URL('samples/two-rail-text.mdg', base), 'utf8');
  const a = run(s, { 'local-font': font.font });
  expect(a.ok).toBe(true);
  if (a.ok) expect(buildGeometry(a.stream).ok).toBe(true);
  expect(run(s, { 'local-font': font.font })).toEqual(a);
  let positions = new Float32Array();
  const view = createModeler({
    fonts: { 'local-font': font.font },
    backend: {
      resize() {},
      upload(g) {
        positions = g.positions.slice();
      },
      render() {},
      isAvailable() {
        return true;
      },
      capturePixels: async () => new Uint8Array(),
      dispose() {},
    },
  });
  expect(view.compile(s).ok).toBe(true);
  const first = positions.slice();
  view.seek(1);
  view.seek(0);
  expect(positions).toEqual(first);
  view.dispose();
});
