import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { denoiseSource, validateDenoise } from './denoise-source.js';
import { diffuseSource } from './diffuse-source.js';
import { loopSource } from './loop-source.js';
const read = (name: string) => readFileSync(new URL(name, import.meta.url), 'utf8');
const trace = read('trace.wgsl');
const record = read('denoise-record.wgsl');
for (const source of [trace, diffuseSource(trace, read('diffuse-proxy.wgsl'))]) {
  const result = denoiseSource(source, record);
  assert.match(result, /denoiseRecord\(pixel/);
  assert.match(result, /denoiseDirect=direct/);
  assert.match(result, /if \(bounce==0u\)/);
  assert.match(loopSource(result, 'bounded'), /spikeTraversalStep/);
}
assert.throws(() => denoiseSource('changed transport', record), /hook changed/);
for (const value of [false, true]) validateDenoise(value);
for (const value of ['on', 1, null, undefined]) assert.throws(() => validateDenoise(value));
console.log('PASS diffuse denoise source hooks and atomic setting validation');
