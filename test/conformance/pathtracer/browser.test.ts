import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, it } from 'vitest';
it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R042] [RND-R039] [RND-R040] [RND-R043] [RND-R044] [RND-R045] [RND-R046] [RND-R047] [RND-R048] [RND-R049] [RND-R051] traces real images, progressive revisions and isolated captures',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/pathtracer-browser.mjs']);
    expect(r.stdout).toContain('PASS');
  },
  180000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R053] [RND-R054] [RND-R055] evaluates GPU Fresnel mixtures, mirrored emission and analytic metal spheres',
  async () => {
    const r = await promisify(execFile)(process.execPath, [
      'scripts/material-reflection-browser.mjs',
    ]);
    expect(r.stdout).toContain('PASS material reflection');
  },
  180000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R058] [RND-R059] renders spherical lights, soft shadows, mirror visibility and radius snapshots',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/spherical-lights-browser.mjs']);
    expect(r.stdout).toContain('PASS spherical lights');
  },
  180000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R062] [RND-R063] [RND-R064] evaluates runtime-lit normal maps, fallback, isolation and cache lifecycle on GPU',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/normal-maps-browser.mjs']);
    expect(r.stdout).toContain('PASS normal maps');
  },
  180000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R065] [RND-R066] [RND-R067] [RND-R068] renders targeted planar and spherical connections with suppression and cache isolation',
  async () => {
    const r = await promisify(execFile)(process.execPath, [
      'scripts/reflection-targets-browser.mjs',
    ]);
    expect(r.stdout).toContain('PASS reflection targets');
  },
  300000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R070] [RND-R071] [RND-R072] [RND-R073] bakes and gathers deterministic caustic photons with snapshot lifecycle',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/photon-mapping-browser.mjs']);
    expect(r.stdout).toContain('PASS photon mapping');
  },
  300000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R082] [RND-R083] [RND-R085] evaluates GGX and renders rough metals',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/glossiness-browser.mjs']);
    expect(r.stdout).toContain('PASS glossiness');
  },
  180000,
);

it.skipIf(process.env.MODELER_WEBGPU_BROWSER !== '1')(
  '[RND-R123] traces high-index matrices and isolates saved scene/pose through photon preparation',
  async () => {
    const r = await promisify(execFile)(process.execPath, ['scripts/bone-tables-browser.mjs']);
    expect(r.stdout).toContain('PASS scalable bone tables');
  },
  180000,
);
