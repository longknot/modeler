import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const clip = path('../../node_modules/polygon-clipping/dist/polygon-clipping.esm.js');
const profiles = path('../../src/geometry/planar-booleans.ts');

// Private instrumentation. Leave the reference engine and installed package on disk intact.
function inject(code, marker, addition) {
  assert.equal(code.split(marker).length, 2, `Check version or layout of ${marker}`);
  return code.replace(marker, () => addition + marker);
}

function expressionSweep(code) {
  let source = inject(
    code,
    '    switch (operation.type) {',
    `
    if (typeof operation.type === 'function') {
      let before = 0, after = 0;
      for (const mp of mpsBefore) before |= mp.bit;
      for (const mp of mpsAfter) after |= mp.bit;
      return this._isInResult = operation.type(before, after, this);
    }
`,
  );
  source = inject(
    source,
    '    operation.numMultiPolys = multipolys.length;',
    `
    multipolys.forEach((mp,i) => {mp.bit = 1 << i;});
`,
  );
  return `${source}
    export function fused(inputs, predicate) {
      // Only a private sweep instance uses the predicate. Release it even on failure.
      try { return operation.run(predicate, inputs[0], inputs.slice(1)); }
      finally { operation.type = undefined; }
    }
  `;
}

function exposeConversion(code) {
  // Share the actual canonicalization, output normals and 8192-point guard.
  const start = code.indexOf('    const polygons = operation(first, ...rest)');
  const end = code.indexOf('    regions.set(result, polygons);', start);
  assert(start > 0 && end > start);
  const output = code
    .slice(start, end)
    .replace('operation(first, ...rest)', 'raw')
    .replace('profiles.some((p) => p.cap)', 'cap');
  assert(!output.includes('profiles.'));
  return `${code}\nexport {region};\nexport function materialize(raw, cap) {\n${output}\nreturn result;\n}\n`;
}

export async function bundle() {
  const output = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'boolean-sweep-experiment',
        enforce: 'pre',
        resolveId(id) {
          if (id === 'fused-sweep') return `${clip}?expression`;
        },
        async load(id) {
          if (id === `${clip}?expression`) return expressionSweep(await readFile(clip, 'utf8'));
          if (id === profiles)
            return exposeConversion((await readFile(profiles, 'utf8')).replaceAll('\r\n', '\n'));
        },
      },
    ],
    build: {
      write: false,
      lib: {
        entry: path('./engine.mjs'),
        name: 'Experiment',
        formats: ['iife'],
        fileName: () => 'experiment.js',
      },
    },
  });
  return output[0].output[0].code;
}

export async function load() {
  const code = await bundle();
  const encoded = Buffer.from(`${code}\nexport default Experiment;`).toString('base64');
  return (await import(`data:text/javascript;base64,${encoded}`)).default;
}
