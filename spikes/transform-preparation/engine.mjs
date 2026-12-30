import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
export const variants = ['stock', 'step', 'A', 'B', 'C'];
const dir = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
function edit(source, before, after) {
  if (source.split(before).length !== 2) throw Error(`Engine hook moved: ${before}`);
  return source.replace(before, () => after);
}

// Load the actual evaluator, retained plan and geometry builder. Changes below
// exist only inside the in-memory bundles. The timed baseline gets no hooks.
export async function bundle(mode, count, trace) {
  const result = await build({
    stdin: {
      resolveDir: dir,
      contents: `
      import {parse,lowerProgram} from '../../src/language/index.ts';
      import {evaluateForAnimation} from '../../src/evaluator/index.ts';
      import {compileAnimationGeometry} from '../../src/animation/strict.ts';
      import {createMulberry32} from '../../src/api/rng.ts';
      import {prepare as compile} from './prepared.mjs';
      export function lower({text,params}){
        const p=parse(text);
        if(!p.ok)throw Error(JSON.stringify(p.diagnostics));
        const l=lowerProgram(p.ast,text,{params});
        if(!l.ok)throw Error(JSON.stringify(l.diagnostics));
        return l.document.scene;
      }
      export const prepare=scene=>compile(scene,'${mode}');
      const options=()=>({t:0,seed:0,rng:createMulberry32()});
      export function evaluate(scene){
        const e=evaluateForAnimation(scene,options());
        if(!e.result.ok) throw Error(JSON.stringify(e.result.diagnostics));
        return e;
      }
      export function build(scene,e){
        const a=compileAnimationGeometry(scene,e.result.stream,e.recording,
          {isosurfaces:scene.settings.isosurfaces},options(),65536,true);
        if(!a.plan||a.parts)throw Error('Expected single retained plan');
        return a;
      }
    `,
    },
    write: false,
    platform: 'node',
    bundle: true,
    format: 'cjs',
    target: 'node22',
    plugins: [
      {
        name: 'prepare-transform',
        setup(b) {
          const ordered = mode === 'ordered' || mode === 'reuse';
          if (ordered)
            b.onLoad({ filter: /\/src\/animation\/plan\.ts$/ }, ({ path }) => {
              let code = readFileSync(path, 'utf8');
              const anchor = '  return {\n    stream: { ...stream, commands },\n    plan: {';
              code = edit(
                code,
                anchor,
                `
  let replay;
  ${anchor}
      schedule(){
        replay=prepareReplay(outputs,liveConnections,${mode === 'reuse'});
      },
      counts(){
        return replay.counts();
      },`,
              );
              code = edit(
                code,
                'samplePrograms(outputs, t, liveConnections, liveValues)',
                'replay.sample(t,liveValues)',
              );
              return {
                contents: `import {schedule as prepareReplay} from '../../spikes/transform-preparation/order.mjs';\n${code}`,
                loader: 'ts',
              };
            });
          if (trace)
            b.onLoad({ filter: /\/src\/geometry\/index\.ts$/ }, ({ path }) => {
              const before =
                '  const second = geometric !== null && dot(geometric, storedNormals) < 0 ? c : b;';
              const code = edit(
                readFileSync(path, 'utf8'),
                before,
                `
            if(geometric)counts.trace(builder.positions.length/12,index,dot(geometric,storedNormals));
            ${before}`,
              );
              return { contents: code, loader: 'ts' };
            });
          b.onLoad({ filter: /\/(evaluator\/frame|math\/quaternions)\.ts$/ }, ({ path }) => {
            let code = readFileSync(path, 'utf8');
            if (path.endsWith('/frame.ts')) {
              if (ordered) code += '\nexport {unitOrientation};';
              const start =
                'export function applyTransform(frame: MutableFrame, transform: Transform): void {';
              if (mode === 'C')
                code = edit(
                  code,
                  start,
                  `${start}\n  if(transform.key==='pose')return applyTrackFrame(frame,transform.value);`,
                );
              if (['A', 'B', 'C'].includes(mode))
                code = edit(
                  code,
                  "    case 'rx':",
                  `
    case 'q':
      frame.orientation = unitOrientation(multiply(frame.orientation,value));
      return;
    case 'rx':`,
                );
              if (count) {
                code = edit(code, start, `${start}\n  counts.dispatch++;`);
                code = edit(
                  code,
                  '  if (total === 1) {',
                  '  if(total!==1)counts.divisions++;\n  if (total === 1) {',
                );
              }
            } else if (count)
              code = edit(
                code,
                '  const half = radians / 2;',
                '  counts.trigPairs++;\n  const half = radians / 2;',
              );
            return { contents: code, loader: 'ts' };
          });
        },
      },
    ],
  });
  const counts = { dispatch: 0, trigPairs: 0, divisions: 0 };
  if (trace) counts.trace = trace;
  const m = { exports: {} };
  const load = new Function('module', 'exports', 'require', 'counts', result.outputFiles[0].text);
  load(m, m.exports, require, counts);
  return {
    ...m.exports,
    reset() {
      const prev = { ...counts };
      for (const k in counts) counts[k] = 0;
      return prev;
    },
  };
}
export async function engines(count = false) {
  const out = {};
  for (const key of variants) out[key] = await bundle(key, count);
  return out;
}
