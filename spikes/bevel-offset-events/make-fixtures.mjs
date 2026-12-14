import { readFileSync, writeFileSync } from 'node:fs';
import { loadFont } from '../../src/fonts/index.ts';
import { orient } from './offset.mjs';
const loaded = loadFont(
  Uint8Array.from(
    readFileSync(
      new URL(
        '../../../modeler-playground/public/fonts/open-sans/OpenSans-Bold.ttf',
        import.meta.url,
      ),
    ),
  ).buffer,
);
if (!loaded.ok) throw Error('Bundled font did not load');
const m = orient(
  loaded.font.outline('MODEL', 0.002)[0].map((p) => [p[0] * 0.8, p[1] * 0.8]),
  -1,
);
const triangle = [
  [-0.1, 0],
  [0.1, 0],
  [0, 1],
];
const notch = [
  [-2, -1],
  [2, -1],
  [2, 2],
  [1, 2],
  [0.01, 0],
  [-0.01, 0],
  [-1, 2],
  [-2, 2],
];
const fixtures = [
  {
    id: 'acute',
    name: 'Acute triangular opening',
    points: orient(triangle, -1),
    hole: true,
    width: 0.02,
    max: 0.15,
    note: 'Expansion grows the acute miter; a triangle alone has no disappearing edge here.',
  },
  {
    id: 'collapse',
    name: 'Shrinking triangle',
    points: orient(triangle, 1),
    hole: false,
    width: 0.12,
    max: 0.18,
    note: 'Beyond its inradius, raw offsets resurrect a triangle with nonzero winding.',
  },
  {
    id: 'notch',
    name: 'Flat-bottomed V-notch',
    points: orient(notch, -1),
    hole: true,
    width: 0.04,
    max: 0.12,
    note: 'The tiny flat ledge disappears as the opening expands.',
  },
  {
    id: 'mapleM',
    name: 'Actual Open Sans Bold M',
    points: m,
    hole: true,
    width: 0.02,
    max: 0.08,
    note: 'Exact MODEL M outline at the plaque scale .8; no source-outline edits.',
  },
];
writeFileSync(
  new URL('./fixtures.mjs', import.meta.url),
  `// Generated from bundled Open Sans Bold via make-fixtures.mjs.\nexport const fixtures = ${JSON.stringify(fixtures, null, 2)};\n`,
);
