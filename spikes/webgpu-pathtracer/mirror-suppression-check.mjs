import assert from 'node:assert/strict';
import { withBrowser } from './browser-harness.mjs';
await withBrowser(async ({ browser, url }) => {
  const p = await browser.newPage();
  p.setDefaultTimeout(300000);
  await p.goto(`${url}?width=64&timing=off`);
  await p.waitForFunction(() => window.spike || document.querySelector('#error').textContent);
  assert.equal(await p.locator('#error').textContent(), '');
  const fixtures = await p.evaluate(async () => {
    const { checkMirrorDiagnosticFixtures: f } = await import('./mirror-diagnostic-fixtures.ts');
    const result = [];
    for (const loops of ['original', 'bounded'])
      for (const variant of ['unsupported', 'untargeted', 'untargeted-zero', 'suppressed'])
        result.push(await f(loops, variant));
    return result;
  });
  console.log(JSON.stringify({ fixtures }));
  console.log(
    await p.evaluate(async () => {
      const app = window.spike;
      await app.selectScene('balls-64');
      await app.render({
        indirectMode: 'normal-guided',
        guidedEstimator: 'connections',
        causticMode: 'paths',
        photonGather: 'reference',
        shadowMode: 'rays',
        denoise: false,
        lightRadius: 0.5,
        samples: 32,
        bounces: 3,
        guidedBudget: 1,
        mirrorView: 'isolated',
        mirrorSource: 'ordinary',
      });
      const before = await app.readRadiance();
      const sum = (a) => a.reduce((v, x, i) => v + (i % 4 === 3 ? 0 : x), 0);
      if (sum(before) <= 0) throw Error('Missing ordinary control energy');
      const toggle = document.querySelector('#suppress-untargeted-mirrors');
      if (toggle.disabled || toggle.checked) throw Error('Wrong suppression default/UI');
      toggle.click();
      await app.render();
      if (sum(await app.readRadiance()) !== 0) throw Error('Untargeted ordinary survived');
      await app.render({ suppressUntargetedMirrors: false });
      if ((await app.readRadiance()).some((v, i) => v !== before[i]))
        throw Error('Off did not restore');
      await app.render({ samples: 8, mirrorSource: 'targeted' });
      const target = await app.readRadiance();
      await app.render({ suppressUntargetedMirrors: true });
      if ((await app.readRadiance()).some((v, i) => v !== target[i]))
        throw Error('Targeted contribution changed');
      if (sum(target) <= 0) throw Error('Empty targeted control');
      let rejected = false;
      try {
        await app.render({ suppressUntargetedMirrors: 1 });
      } catch {
        rejected = true;
      }
      if (!rejected) throw Error('Invalid boolean accepted');
      return {
        ordinaryEnergy: sum(before),
        targetedEnergy: sum(target),
        result: '64 BALL suppression/restoration, preserved targeted light and UI PASS',
      };
    }),
  );
  assert.equal(await p.locator('#error').textContent(), '');
});
