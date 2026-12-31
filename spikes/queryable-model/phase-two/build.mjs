// Expose private engine seams in the probe bundle only. Fail if the matching
// source drifts. Never rewrite a file in src/ or export these hooks from it.
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const adapters = {
  'language/rule-expressions.ts': [
    [
      'return { units: result.concat(helpers),',
      'return { resolved, units: result.concat(helpers),',
    ],
  ],
  'language/lower.ts': [
    ['units: bound,', 'units: bound, resolved,'],
    ['params: params.defs,', 'params: params.defs, resolved,'],
    ['params: built.params,', 'params: built.params, resolved: built.resolved,'],
  ],
  'evaluator/index.ts': [['class EvalState {', 'export class EvalState {']],
  'api/modeler.ts': [
    [
      'const projections = new ProjectionTargets(geometryOptions, this.capture, shared);',
      `$&
    return this.attachPrepared(lowered, geometryOptions, projections, revision, fonts);
  }

  attachPrepared(lowered, geometryOptions, projections, revision = ++this.revision, fonts = {}) {
    const { meshes, heightMaps } = geometryOptions;`,
    ],
  ],
};

await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['api.mjs'],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  outfile: 'dist/probe.mjs',
  plugins: [
    {
      name: 'query-probe',
      setup(builder) {
        const root = fileURLToPath(new URL('../../../src/', import.meta.url));
        const pending = new Set(Object.keys(adapters));
        builder.onLoad({ filter: /\.ts$/ }, async ({ path }) => {
          if (!path.startsWith(root)) return;
          const key = path.slice(root.length);
          if (!pending.delete(key)) return;
          let contents = await readFile(path, 'utf8');
          for (const [from, to] of adapters[key]) {
            if (contents.split(from).length !== 2)
              throw Error(`Recheck private seam in ${key}: ${from}`);
            contents = contents.replace(from, to);
          }
          return { contents, loader: 'ts' };
        });
        builder.onEnd(() => {
          if (pending.size) throw Error(`Missing probe inputs: ${[...pending]}`);
        });
      },
    },
  ],
});

// Inline the same probe for a local file that needs no development server.
const demo = await build({
  absWorkingDir: fileURLToPath(new URL('.', import.meta.url)),
  entryPoints: ['demo.mjs'],
  bundle: true,
  format: 'iife',
  minify: true,
  write: false,
});
const template = await readFile(new URL('./template.html', import.meta.url), 'utf8');
await writeFile(
  new URL('./dist/demo.html', import.meta.url),
  template.replace('/* bundle */', () => demo.outputFiles[0].text),
);
