// Rebuild each captured index and replay its complete prefix scan.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FaceIndex, previous, ready, variant } from './cutoff-control.mjs';

const { compileGeometry } = await import('../../src/index.ts');
ready();
const Original = previous(() => FaceIndex);
assert.notEqual(Original, FaceIndex);
const counts = process.argv.includes('--counts');
const cpu = process.argv.includes('--cpu');

function shuffle(faces) {
  const a = faces.slice();
  let seed = 123456;
  for (let i = a.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const variants = { original: Original, cutoff: FaceIndex };
if (counts) variants.contiguous = await variant('contiguous');
for (const name of ['flange', 'manifold', 'shadows']) {
  const groups = new Set();
  const pairs = FaceIndex.prototype.pairs;
  FaceIndex.prototype.pairs = function (face, i) {
    if (i !== undefined) groups.add(this.faces);
    return pairs.call(this, face, i);
  };
  try {
    const result = compileGeometry(readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'));
    assert(result.ok && groups.size);
  } finally {
    FaceIndex.prototype.pairs = pairs;
  }
  for (const layout of counts ? ['input', 'shuffled'] : ['input']) {
    const data = layout === 'input' ? [...groups] : [...groups].map(shuffle);
    let reads = 0;
    function run(Index) {
      reads = 0;
      return data.map((faces) => {
        const index = new Index(faces);
        return faces.map((face, i) =>
          index.query(
            counts
              ? {
                  get bounds() {
                    reads++;
                    return face.bounds;
                  },
                }
              : face,
            i,
          ),
        );
      });
    }
    const expected = run(Original);
    if (!counts) assert.deepEqual(run(FaceIndex), expected);
    const keys = Object.keys(variants);
    // Batch short CPU measurements to avoid scheduler tick quantization.
    const repeats = cpu ? { flange: 1, manifold: 3, shadows: 32 }[name] : 1;
    const cycle = [...keys, ...keys.toReversed(), ...keys.toReversed(), ...keys];
    for (const key of counts ? keys : cpu ? [...cycle, ...cycle, ...cycle] : cycle) {
      const before = cpu && process.threadCpuUsage();
      const start = performance.now();
      const results = Array.from({ length: repeats }, () => run(variants[key]));
      const ms = performance.now() - start;
      const usage = before && process.threadCpuUsage(before);
      for (const actual of results) assert.deepEqual(actual, expected);
      const time = usage ? (usage.user + usage.system) / 1000 : ms;
      console.log(name, layout, data.length, key, counts ? reads : (time / repeats).toFixed(2));
    }
  }
}
