import assert from 'node:assert/strict';
import test from 'node:test';
import { checker, validateImage, validateSettings } from './texture.mjs';

test('[TEX-S002] validates image size and copies accepted bytes', () => {
  const image = checker();
  const copy = validateImage(image);
  image.data.fill(0);
  assert.ok(copy.data.some((v) => v > 0));
  for (const bad of [
    null,
    { width: 0, height: 2, data: new Uint8Array(0) },
    { width: 4097, height: 1, data: new Uint8Array(4) },
    { width: 1, height: 1, data: new Uint8Array(3) },
  ])
    assert.throws(() => validateImage(bad));
});
test('[TEX-S003] [TEX-S004] textured defaults disable hue; settings reject invalid values', () => {
  const settings = validateSettings({});
  assert.equal(settings.enabled, true);
  assert.equal(settings.hue, false);
  assert.equal(settings.wrap, 'repeat');
  for (const bad of [
    { scale: [0, 1] },
    { offset: [Number.NaN, 0] },
    { wrap: 'bad' },
    { filter: 'bad' },
    { enabled: 1 },
    { hue: 'yes' },
  ])
    assert.throws(() => validateSettings(bad));
  assert.deepEqual(validateSettings({ offset: [-2, 3], scale: [2, 4] }).offset, [-2, 3]);
});

test('[TEX-S005] latest image wins; failure/disposal never accept stale decodes', async () => {
  const { latestLoader } = await import('./texture.mjs');
  const pending = new Map();
  const accepted = [];
  const loader = latestLoader(
    (key) => new Promise((resolve, reject) => pending.set(key, { resolve, reject })),
    (value) => accepted.push(value),
  );
  const a = loader.load('a');
  const b = loader.load('b');
  pending.get('b').resolve('new');
  assert.equal(await b, true);
  pending.get('a').resolve('old');
  assert.equal(await a, false);
  const c = loader.load('c');
  pending.get('c').reject(Error('bad'));
  await assert.rejects(c);
  const d = loader.load('d');
  loader.dispose();
  pending.get('d').resolve('disposed');
  assert.equal(await d, false);
  assert.deepEqual(accepted, ['new']);
});
