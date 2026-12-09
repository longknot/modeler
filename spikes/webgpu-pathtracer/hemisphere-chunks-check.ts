import assert from 'node:assert/strict';
import {
  packHemisphereParameters,
  runHemisphereChunks,
  sumHemisphereTimes,
} from './hemisphere-chunks.js';
const values = new BigUint64Array(24);
values.set([10000000000000000n, 10000000001000000n], 0);
values.set([10000000010000000n, 10000000012000000n], 8);
values.set([10000000100000000n, 10000000103000000n], 16);
assert.equal(sumHemisphereTimes(values, 3), 6);
values[17] = 0n;
assert.equal(sumHemisphereTimes(values, 3), null);
for (const batched of [false, true])
  for (const profile of [false, true]) {
    const groups: number[][] = [];
    let active = 0;
    let yields = 0;
    const result = await runHemisphereChunks({
      total: 67,
      step: 4,
      batched,
      current: () => true,
      yield: async () => {
        yields++;
      },
      submit: async (entries) => {
        assert.equal(active++, 0, 'Only one chunk in flight');
        groups.push(entries.map((e) => e.offset));
        const bytes = packHemisphereParameters(
          entries,
          256,
          (e) => new Uint32Array([e.offset, e.count, ...Array(10).fill(e.slot)]),
        );
        for (const e of entries) {
          const got = new Uint32Array(bytes.buffer, e.slot * 256, 12);
          assert.equal(got[0], e.offset);
          assert.equal(got[1], e.count);
          if (e.offset === 64) assert.equal(e.count, 3);
          assert.equal(got[11], e.slot);
        }
        await Promise.resolve();
        active--;
        return {
          gpuMs: profile ? entries.length : null,
          readbacks: profile ? 1 : 0,
          elapsedMs: entries.length,
        };
      },
    });
    assert.ok(result);
    assert.equal(result.dispatches, 17);
    assert.equal(result.submissions, batched ? 3 : 17);
    assert.equal(result.readbacks, profile ? result.submissions : 0);
    assert.equal(result.gpuMs, profile ? 17 : null);
    assert.deepEqual(
      groups.flat(),
      Array.from({ length: 17 }, (_, i) => i * 4),
    );
    assert.ok(yields > 0);
    assert.ok(groups.every((g) => g.length <= (batched ? 8 : 1)));
  }
let current = true;
let calls = 0;
const cancelled = await runHemisphereChunks({
  total: 100,
  step: 1,
  batched: true,
  current: () => current,
  yield: async () => {},
  submit: async () => {
    calls++;
    current = false;
    return { gpuMs: 1, readbacks: 1, elapsedMs: 1 };
  },
});
assert.equal(cancelled, null);
assert.equal(calls, 1, 'No submission after cancellation');
const heavy: number[] = [];
await runHemisphereChunks({
  total: 4,
  step: 1,
  batched: true,
  current: () => true,
  yield: async () => {},
  submit: async (e) => {
    heavy.push(e.length);
    return { gpuMs: 100, readbacks: 1, elapsedMs: 100 };
  },
});
assert.deepEqual(heavy, [1, 1, 1, 1]);
await assert.rejects(
  runHemisphereChunks({
    total: 4,
    step: 1,
    batched: true,
    current: () => true,
    yield: async () => {},
    submit: async () => {
      throw Error('read failed');
    },
  }),
  /read failed/,
);
console.log(
  'Hemisphere chunk ordering, aligned parameters, timing sums, adaptive limits and cancellation PASS',
);
