// [DSP-S005] One fresh process per experiment so high-water marks are independent.
import { execFileSync } from 'node:child_process';
import { cpus } from 'node:os';
import { examples } from './examples.mjs';
import { build, prepare } from './surface.mjs';

const [, file, key, mode, filter] = process.argv;
const repeats = 5;
if (!key) {
  const rows = [];
  for (const name of Object.keys(examples())) {
    const modes =
      name === 'moon'
        ? ['linear', 'pn', 'sphere']
        : name === 'island'
          ? ['linear']
          : ['linear', 'pn'];
    for (const method of modes)
      for (const interpolation of ['bilinear', 'spline']) {
        const row = execFileSync(
          process.execPath,
          ['--expose-gc', file, name, method, interpolation],
          { encoding: 'utf8' },
        );
        rows.push(JSON.parse(row));
      }
  }
  console.log(
    JSON.stringify(
      { version: process.version, platform: process.platform, cpu: cpus()[0].model, repeats, rows },
      null,
      2,
    ),
  );
} else {
  const { base, image, material } = examples()[key];
  const config = { ...material, interpolation: filter };
  const measure = () => {
    const t = performance.now();
    const s = prepare(base, material.subdivision, mode);
    const t1 = performance.now();
    const { times, mesh } = build(s, image, config);
    const end = performance.now();
    let maxError = 0;
    if (key === 'moon' || key === 'tube')
      for (const [x, y, z] of s.p) {
        const delta = key === 'moon' ? Math.hypot(x, y, z) - 1 : Math.hypot(x, z) - 0.65;
        maxError = Math.max(maxError, Math.abs(delta));
      }
    return {
      times: { prepare: t1 - t, ...times, total: end - t },
      maxError,
      points: s.p.length,
      triangles: s.faces.length / 3,
      meshBytes: Object.values(mesh).reduce((sum, array) => sum + array.byteLength, 0),
    };
  };
  const { points, triangles, meshBytes, maxError } = measure();
  const results = Array.from({ length: repeats }, () => {
    global.gc();
    return measure().times;
  });
  const medianMs = {};
  for (const k of Object.keys(results[0]))
    medianMs[k] = Number(
      results
        .map((r) => r[k])
        .sort((a, b) => a - b)
        [Math.floor(repeats / 2)].toFixed(2),
    );
  console.log(
    JSON.stringify({
      key,
      mode,
      filter,
      points,
      triangles,
      meshBytes,
      peakRssKiB: process.resourceUsage().maxRSS,
      medianMs,
      ...(['moon', 'tube'].includes(key) ? { maxRadiusError: maxError } : {}),
    }),
  );
}
