import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
// Generate a private bundle in memory. Keep the actual engine predicates
// and reference loop, and fail loudly if the source layout changes.
import { build } from 'vite';

function instrument(code) {
  const loop = code.indexOf('  for (let i = 0; i < edges.length; i++) {');
  const inner = code.indexOf('    for (let j = i + 1; j < edges.length; j++) {', loop);
  const predicate = code.indexOf('      const adjacent =', inner);
  const end = code.indexOf('    }\n  }\n  rings.sort(', predicate);
  assert(
    loop > 0 && inner > loop && predicate > inner && end > predicate,
    'Check the production pair loop',
  );
  const resume = code.indexOf('  rings.sort(', end);
  const pair = code.slice(predicate, end);
  assert.equal(pair.match(/continue;/g)?.length, 1);
  assert.match(code.slice(loop, inner), /Repeated contour vertex/);
  assert.match(pair, /Intersecting contours/);
  return `import {enumerate} from '${fileURLToPath(new URL('./spatial.mjs', import.meta.url))}';
  let strategy="auto";
  export function select(name){strategy=name}
  ${code.slice(0, loop)}

    ${code.slice(loop, inner)}
    }
    enumerate(strategy,edges,(i,j)=>{
      const a=at(edges,i),b=at(edges,j);
      ${pair.replace('continue;', 'return;')}
    });
  ${code.slice(resume)}`;
}

export async function bundle(name = 'Probe') {
  const target = fileURLToPath(new URL('../../src/geometry/compound-profile.ts', import.meta.url));
  const builder = fileURLToPath(new URL('../../src/geometry/index.ts', import.meta.url));
  const entry = fileURLToPath(new URL('./probe-entry.mjs', import.meta.url));
  const output = await build({
    configFile: false,
    logLevel: 'error',
    plugins: [
      {
        name: 'contour-spike',
        enforce: 'pre',
        resolveId(id) {
          if (id === entry) return entry;
        },
        load(id) {
          // Keep the all-pairs baseline and the experimental variants comparable
          // after SPEC-1200 replaced the original loop and added cap reuse.
          if (name !== 'Current' && (id === target || id === builder)) {
            const file = id === target ? 'compound-profile.ts' : 'index.ts';
            return execFileSync(
              'git',
              ['show', `43602e24ea6cd97f94da8dac79f6a0f719e80609:src/geometry/${file}`],
              {
                cwd: new URL('../../', import.meta.url),
                encoding: 'utf8',
              },
            );
          }
          if (id === entry && name !== 'Probe')
            return `export {compileGeometry} from '../../src/index.ts';
       export {classifiedPolygons} from '../../src/geometry/compound-profile.ts';
       ${name === 'Current' ? "export {visitContourPairs} from '../../src/geometry/contour-index.ts';" : ''}
       export function select(){}`;
          if (id === entry)
            return `export {compileGeometry} from '../../src/index.ts';
      export {classifiedPolygons,select} from '../../src/geometry/compound-profile.ts';
      export {run} from './timing.mjs';`;
        },
        transform(code, id) {
          if (name === 'Probe' && id === target) return instrument(code.replaceAll('\r\n', '\n'));
        },
      },
    ],
    build: { write: false, lib: { entry, name, formats: ['iife'], fileName: () => 'probe.js' } },
  });
  return output[0].output[0].code;
}

export async function loadProbe(name) {
  const code = await bundle(name);
  const url = Buffer.from(`${code}\nexport default ${name};`).toString('base64');
  return (await import(`data:text/javascript;base64,${url}`)).default;
}
