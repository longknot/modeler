import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

// Instrument one indexed expansion site in a throwaway bundle. Fail closed
// if the evaluator changes. Never rewrite a source file or ship the hook.
async function bundle() {
  let patched = false;
  const result = await build({
    entryPoints: [fileURLToPath(new URL('runtime.mjs', import.meta.url))],
    bundle: true,
    write: false,
    format: 'esm',
    minify: true,
    plugins: [
      {
        name: 'project-experiment',
        setup(builder) {
          builder.onLoad({ filter: /src[/\\]evaluator[/\\]index\.ts$/ }, async ({ path }) => {
            const source = await readFile(path, 'utf8');
            const call = 'this.expandIteratorClauses(rule, index + 1, next, depth, i);';
            const loop = 'const track = this.clauseTrack(clause);';
            const begin = source.indexOf('private expandIteratorClauses(');
            const end = source.indexOf('private executeRepeat(', begin);
            const body = source.slice(begin, end);
            if (
              patched ||
              begin < 0 ||
              end < 0 ||
              body.split(call).length !== 2 ||
              body.split(loop).length !== 2
            )
              throw Error('Review evaluator hook');
            patched = true;
            const instrumented = body
              .replace(loop, `const project = projector(rule.name, this.mode);\n${loop}`)
              .replace(call, `if (!project || project(next)) ${call}`);
            return {
              loader: 'ts',
              contents: `import { projector } from '../../spikes/surface-projection/runtime.mjs';\n${source.replace(body, () => instrumented)}`,
            };
          });
        },
      },
    ],
  });
  if (!patched) throw Error('Missing evaluator hook');
  return result.outputFiles[0].text;
}

export async function experiment() {
  const code = await bundle();
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
}
