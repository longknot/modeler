// Split boundary time without a timer or contact classification per triangle pair.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

let totals;
export function add(key, ms) {
  totals[key] = (totals[key] ?? 0) + ms;
}
const pending = new Set(['boundary', 'spatial']);
const hook = registerHooks({
  load(url, context, next) {
    const result = next(url, context);
    const name = url.match(/\/geometry\/solids\/(boundary|spatial)\.ts$/)?.[1];
    if (!pending.delete(name)) return result;
    let source = String(result.source);
    function replace(from, to) {
      assert(source.includes(from), from);
      source = source.replace(from, to);
    }
    if (name === 'boundary') {
      replace(
        'requireSolid(faces.length<=4096',
        `
 const start=performance.now();let last=start;
 function mark(key){const now=performance.now();addTime(key,now-last);last=now;}
 requireSolid(faces.length<=4096`,
      );
      for (const [key, marker] of [
        ['inputs', 'const shapes=indexedFaces'],
        ['faces', 'const groups=connected'],
        ['connectivity', 'const index=new FaceIndex'],
        ['tree', 'const classify=planeSigns'],
        ['shells', 'let sum=Volume.shell'],
        ['volume', 'volumes.push(sum)'],
      ]) {
        replace(marker, `mark("${key}");${marker}`);
      }
      replace(
        'for(const j of index.pairs(f,i))checkPair(f,at(shapes,j),classify);',
        `{
 const ids=index.pairs(f,i);
 mark('candidates');
 addTime('pairs',ids.length);
 for(const j of ids)checkPair(f,at(shapes,j),classify);
 mark('contacts');
 }`,
      );
      replace(
        'return finish(vertices,faces,sources,shells,Volume.total(volumes))',
        `const output=finish(vertices,faces,sources,shells,Volume.total(volumes));mark('shells');addTime('boundary',performance.now()-start);return output;`,
      );
    } else {
      replace(
        'const ids=this.query(face,before);',
        `const begin=performance.now();const ids=this.query(face,before);if(before!==undefined){addTime('xyz',performance.now()-begin);addTime('boxes',ids.length);}`,
      );
    }
    return {
      ...result,
      source: `import {add as addTime} from ${JSON.stringify(import.meta.url)};\n${source}`,
    };
  },
});
async function run() {
  const { compileGeometry, exportGLB } = await import('../../src/index.ts');
  hook.deregister();
  assert.equal(pending.size, 0);
  for (const name of ['flange', 'manifold', 'shadows']) {
    const source = readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8');
    const digest = (r) => {
      assert(r.ok, JSON.stringify(r.diagnostics));
      return createHash('sha256').update(exportGLB(r.geometry)).digest('hex');
    };
    totals = {};
    const expected = digest(compileGeometry(source));
    for (let i = 0; i < 5; i++) {
      totals = {};
      const start = performance.now();
      const r = compileGeometry(source);
      totals.elapsed = performance.now() - start;
      assert.equal(digest(r), expected);
      totals.other = totals.boundary - totals.contacts;
      totals.diagonal = totals.candidates - totals.xyz;
      console.log(JSON.stringify({ name, expected, ...totals }));
    }
  }
}
setImmediate(run);
