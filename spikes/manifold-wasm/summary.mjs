import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
const read = (file) =>
  readFileSync(join(process.argv[2], file), 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line));
function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  return (sorted[Math.floor((values.length - 1) / 2)] + sorted[Math.floor(values.length / 2)]) / 2;
}
const startup = read('startup').map((x) => x.importMs + x.setupMs);
console.log('Local initialization ms', median(startup));
for (const [a, b] of [
  ['normal', 'reverse'],
  ['float32', 'float32-reverse'],
]) {
  const data = [...read(a), ...read(b)];
  for (const name of ['flange', 'manifold', 'shadows']) {
    for (const mode of [a === 'normal' ? 'native' : 'rounded', 'wasm']) {
      const rows = data.filter((x) => x.name === name && x.mode === mode && x.index >= 2);
      assert.equal(rows.length, 8);
      const complete = rows.every((r) => !r.error);
      const fields = complete ? ['prepare', 'combine', 'buffers', 'total'] : ['prepare', 'combine'];
      console.log(
        name,
        mode,
        complete ? rows[0].tris : 'conversion failed',
        Object.fromEntries(fields.map((k) => [k, median(rows.map((r) => r[k])).toFixed(3)])),
      );
    }
  }
}
