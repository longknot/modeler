import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { Session } from 'node:inspector/promises';
import { arch, cpus, platform } from 'node:os';

const [mode, prefix, count = '1', path = 'test/fixtures/models/solid-flange.mdg'] =
  process.argv.slice(2);
assert(
  prefix && ['cpu', 'stages', 'plain'].includes(mode) && /^[1-9]\d*$/.test(count),
  'Use node --import tsx spikes/solid-profile/run.mjs cpu|stages|plain OUTPUT_PREFIX [RUNS] [MDG]',
);
const input = readFileSync(path, 'utf8');
const observer = mode === 'stages' ? await import('./observe.mjs') : null;
const { compileGeometry, exportGLB } = await import('../../src/index.ts');
observer?.ready();
const session = mode === 'cpu' ? new Session() : null;
if (session) {
  session.connect();
  await session.post('Profiler.enable');
  await session.post('Profiler.setSamplingInterval', { interval: 1000 });
}
const digest = (data) => createHash('sha256').update(data).digest('hex');
const runs = [];
for (let i = 0; i < Number(count); i++) {
  observer?.reset();
  if (session) await session.post('Profiler.start');
  const cpu = process.cpuUsage();
  const start = performance.now();
  const result = compileGeometry(input);
  const elapsedMs = performance.now() - start;
  const { user, system } = process.cpuUsage(cpu);
  if (session) {
    const { profile } = await session.post('Profiler.stop');
    writeFileSync(`${prefix}-${i + 1}.cpuprofile`, JSON.stringify(profile));
  }
  assert(result.ok, JSON.stringify(result.diagnostics));
  const glb = exportGLB(result.geometry);
  const sha256 = digest(glb);
  if (i) assert.equal(sha256, runs[0].sha256);
  const row = {
    elapsedMs,
    cpuMs: (user + system) / 1000,
    triangles: result.geometry.positions.length / 12,
    sha256,
    stages: observer?.stages,
  };
  runs.push(row);
  console.log(
    mode,
    i + 1,
    Math.round(elapsedMs),
    'ms',
    row.triangles,
    'triangles',
    sha256.slice(0, 12),
  );
}
session?.disconnect();
writeFileSync(
  `${prefix}.json`,
  `${JSON.stringify(
    {
      mode,
      path,
      sourceHash: digest(input),
      node: process.version,
      host: [platform(), arch(), cpus()[0]?.model],
      runs,
    },
    null,
    2,
  )}\n`,
);
