import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
const path = (name) => fileURLToPath(new URL(name, import.meta.url));
const blocked = /(?:^|\/)(?:polygon-clipping|splaytree|robust-predicates)(?:\/|$)/;
export async function make(native, umd = false) {
  const filtered = native === 'filtered';
  const name = filtered ? 'Filtered' : native ? 'Native' : 'Reference';
  const plugins = native
    ? [
        {
          name: 'private-clipper',
          enforce: 'pre',
          resolveId(id) {
            if (id === 'polygon-clipping')
              return path(filtered ? './filtered.mjs' : './native.mjs');
            if (blocked.test(id)) throw Error(`Unexpected import ${id}`);
          },
          moduleParsed(info) {
            if (blocked.test(info.id)) throw Error(`Unexpected transitive dependency ${info.id}`);
          },
        },
      ]
    : [];
  const result = await build({
    root: path('../../'),
    configFile: false,
    plugins,
    logLevel: 'error',
    build: {
      write: false,
      sourcemap: umd,
      lib: {
        entry: path(umd ? '../../src/index.ts' : './harness.mjs'),
        name: umd ? 'Modeler' : name,
        formats: [umd ? 'umd' : 'iife'],
        fileName: () => (umd ? 'modeler.umd.cjs' : 'test.js'),
      },
    },
  });
  const chunk = result[0].output.find((o) => o.type === 'chunk');
  const ids = Object.keys(chunk.modules);
  assert.equal(
    ids.some((id) => blocked.test(id)),
    !native,
  );
  assert.equal(ids.includes(path('./native.mjs')), !!native);
  assert.equal(ids.includes(path('./filtered.mjs')), filtered);
  assert.deepEqual(chunk.imports, []);
  assert.deepEqual(chunk.dynamicImports, []);
  return {
    code: chunk.code,
    bytes: Buffer.byteLength(chunk.code),
    gzip: gzipSync(chunk.code).length,
    packages: [
      ...new Set(
        ids
          .filter((id) => id.includes('/node_modules/'))
          .map((id) => id.split('/node_modules/').pop().split('/')[0]),
      ),
    ].sort(),
  };
}
export async function load(native) {
  const { code } = await make(native);
  const bytes = Buffer.from(
    `${code}\nexport default ${native === 'filtered' ? 'Filtered' : native ? 'Native' : 'Reference'};`,
  ).toString('base64');
  return (await import(`data:text/javascript;base64,${bytes}`)).default;
}
