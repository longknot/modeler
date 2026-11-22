import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.goto(`${url}?width=64&timing=off`);
  await page.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await page.locator('#error').textContent(), '');
  const fixtures = await page.evaluate(async () => {
    const { checkSurfaceProbeFixtures } = await import(
      '/spikes/webgpu-pathtracer/surface-probe-fixtures.ts'
    );
    const { checkProbeLookup } = await import(
      '/spikes/webgpu-pathtracer/surface-probe-lookup-fixtures.ts'
    );
    const { checkProbeProjection } = await import(
      '/spikes/webgpu-pathtracer/surface-probe-projection-fixture.ts'
    );
    return {
      bake: await checkSurfaceProbeFixtures(),
      lookup: await checkProbeLookup(),
      projection: await checkProbeProjection(),
    };
  });
  console.log('GPU PROBE FIXTURES', JSON.stringify(fixtures));
  const result = await page.evaluate(async () => {
    const a = window.spike;
    const { loopImageHash: hash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
    const check = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    const baseline = await a.render({ indirectMode: 'paths', samples: 4, seed: 17, bounces: 3 });
    check(
      (await hash(await a.readRadiance())) ===
        '20760095c3ec41e63809ab1ab7793c11d928c0344cf92097d7c0351f02bb14a7',
      'Default fingerprint changed',
    );
    check(baseline.surfaceProbes.probeBytes === 0, 'Default allocated probes');
    await a.selectScene('probe-mirrors');
    await a.idle();
    try {
      await a.render({ indirectMode: 'surface-probes', probeBudget: 64, samples: 2 });
    } catch (e) {
      throw Error(`${e}\n${document.querySelector('#error').textContent}`);
    }
    const first = a.stats();
    const image = await a.readRadiance();
    check(image.every(Number.isFinite), 'Nonfinite probe render');
    check(
      first.surfaceProbes.probeCount === 64 && first.surfaceProbes.builds === 1,
      'No probe cache',
    );
    const cache = await a.readSurfaceProbes();
    check(cache.every(Number.isFinite), 'Invalid cached irradiance');
    check(
      Array.from({ length: 64 }, (_, i) => cache[16 + i * 16 + 11]).every((x) => x === 1),
      'Unpublished probes',
    );
    const repeated = await a.render({ samples: 4 });
    check(repeated.surfaceProbes.reused, 'Samples rebuilt probes');
    const expected = await hash(await a.readRadiance());
    await a.render({ batching: false });
    check((await hash(await a.readRadiance())) === expected, 'Batching changed probe image');
    a.orbit(0.01, 0.01);
    await a.idle();
    check(a.stats().surfaceProbes.reused, 'Camera rebuilt world cache');
    a.reset();
    await a.idle();
    await a.setResolution(65);
    await a.idle();
    check(a.stats().surfaceProbes.reused, 'Resolution rebuilt cache');
    await a.setResolution(64);
    await a.idle();
    await a.render({ denoise: true });
    check((await a.readRadiance(true)).every(Number.isFinite), 'Probe denoise integration invalid');
    await a.render({ shadowMode: 'raster-map', cameraSamples: 1, shadowSamples: 1, samples: 1 });
    check((await a.readRadiance()).every(Number.isFinite), 'Circular probes invalid');
    const changed = await a.render({ seed: 18 });
    check(!changed.surfaceProbes.reused, 'Changed lighting settings reused stale cache');
    await a.render({
      seed: 17,
      samples: 4,
      bounces: 3,
      indirectMode: 'one-bounce',
      shadowMode: 'raster-map',
      cameraSamples: 1,
      denoise: true,
    });
    const mirrorReference = await a.readRadiance();
    const guides = await a.readDenoiseGuides();
    const sceneStats = a.stats();
    await a.render({ indirectMode: 'surface-probes' });
    const mirrorImage = await a.readRadiance();
    let mirrors = 0;
    for (let i = 0; i < mirrorImage.length / 4; i++) {
      const triangle = guides[i * 16 + 7] - 1;
      if (
        triangle >= sceneStats.triangles - sceneStats.mirrorTriangles &&
        triangle < sceneStats.triangles
      ) {
        mirrors++;
        for (let c = 0; c < 3; c++)
          check(
            mirrorImage[i * 4 + c] === mirrorReference[i * 4 + c],
            'Primary mirror transport changed',
          );
      }
    }
    check(mirrors > 0, 'Missing exact primary-mirror witness');
    await a.render({ bounces: 1, denoise: false });
    const directHash = await hash(await a.readRadiance());
    await a.render({ indirectMode: 'one-bounce' });
    check((await hash(await a.readRadiance())) === directHash, 'Budget1 changed direct image');
    await a.render({ indirectMode: 'surface-probes', bounces: 3, probeSimplified: false });
    check(!a.stats().surfaceProbes.reused, 'Cut choice failed to rebuild');
    const state = a.stats();
    for (const patch of [{ probeBudget: 1 }, { probeSimplified: 'yes' }]) {
      let failed = false;
      try {
        await a.render(patch);
      } catch {
        failed = true;
      }
      check(
        failed && a.stats().revision === state.revision,
        'Invalid probe setting mutated renderer',
      );
    }
    return { first: first.surfaceProbes, last: a.stats().surfaceProbes, hash: expected };
  });
  console.log('PROBE BROWSER PASS', JSON.stringify(result));
  await page.evaluate(() => window.spike.dispose());
  await page.close();
  const bounded = await browser.newPage();
  bounded.setDefaultTimeout(60000);
  await bounded.goto(`${url}?width=64&timing=off&loops=bounded&scene=probe-mirrors`);
  await bounded.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  const lifecycle = await bounded.evaluate(async () => {
    const a = window.spike;
    const { loopImageHash: hash } = await import('/spikes/webgpu-pathtracer/loop-client.mjs');
    const check = (ok, msg) => {
      if (!ok) throw Error(msg);
    };
    await a.render({
      indirectMode: 'surface-probes',
      probeBudget: 64,
      samples: 4,
      seed: 17,
      bounces: 3,
    });
    const imageHash = await hash(await a.readRadiance());
    const builds = a.stats().surfaceProbes.builds;
    const old = a.render({ seed: 99 });
    await new Promise((r) => setTimeout(r, 16));
    await a.render({ indirectMode: 'paths', samples: 1, seed: 100 });
    await old;
    check(
      a.stats().available && a.stats().indirectMode === 'paths' && a.stats().completedSamples === 1,
      'Cancelled bake published stale frame',
    );
    check(a.stats().surfaceProbes.builds === builds, 'Cancelled bake published stale cache');
    await a.render({ indirectMode: 'surface-probes', samples: 4, seed: 17 });
    check((await hash(await a.readRadiance())) === imageHash, 'Cancelled bake poisoned cache');
    const disposed = a.render({ seed: 101 });
    await new Promise((r) => setTimeout(r, 16));
    a.dispose();
    try {
      await disposed;
    } catch {}
    check(
      !a.stats().available && a.stats().surfaceProbes.probeBytes === 0,
      'Dispose retained probe buffer',
    );
    return { imageHash, cancelled: true, disposed: true };
  });
  assert.equal(lifecycle.imageHash, result.hash);
  console.log('PROBE BOUNDED AND LIFECYCLE PASS', JSON.stringify(lifecycle));
});
