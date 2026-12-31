import { deepStrictEqual } from 'node:assert';
import { expect, it } from 'vitest';
import { compileGeometry } from '../../../src/index.js';
import { bound, linkage, platform, value } from './model-fixtures.js';

it('[API-R089] matches headless clamping admission and snapshots', async () => {
  const model = bound(linkage);
  for (const time of [0.5, -1, 4, 0, 1.5]) {
    const ref = compileGeometry(linkage, { time });
    expect(ref.ok).toBe(true);
    const r = model.sample({ time });
    deepStrictEqual(r, ref);
    r.geometry?.positions.fill(99);
    r.anchors?.[0]?.matrix.fill(1);
    deepStrictEqual(await model.sampleAsync({ time }), ref);
  }
  model.dispose();
  const bad = linkage.replace('rule MOVING : DRIVER', 'rule MOVING : DRIVER dynamic');
  const rejected = bound(bad);
  expect(rejected.sample()).toEqual(compileGeometry(bad));
  expect(rejected.sample().ok).toBe(false);
  rejected.dispose();
});
it('[API-R090] records reached names on warm and cold samples only', async () => {
  const src = platform.replace('MARK * SITES', 'MARK * EMPTY');
  const model = bound(src);
  value(model.surface('OTHER'));
  const names = ['OTHER', 'LAND', 'UNKNOWN', 'LAND'];
  const ref = compileGeometry(src, { captureProjectionTargets: names });
  for (const warm of [false, true]) {
    const pending = model.sampleAsync({ captureProjectionTargets: [...names] });
    const r = await pending;
    deepStrictEqual(r, ref);
    if (!r.ok) throw Error('failed');
    expect([...(r.projectionTargets?.keys() ?? [])]).toEqual(['LAND']);
    r.projectionTargets?.get('LAND')?.positions.fill(99);
    if (!warm) value(model.surface('LAND'));
  }
  expect(model.sample()).not.toHaveProperty('projectionTargets');
  expect(model.sample({ captureProjectionTargets: [] })).toMatchObject({
    projectionTargets: new Map(),
  });
  model.dispose();
});
