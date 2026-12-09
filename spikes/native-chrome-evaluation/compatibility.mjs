import { mkdir, readFile, stat } from 'node:fs/promises';
export async function compatibility(_browser, page, session, launch, output) {
  await page.setContent('<input type="file" id="file">');
  await page.locator('#file').setInputFiles({
    name: 'evaluation.mdg',
    mimeType: 'text/plain',
    buffer: Buffer.from('startshape SCENE\nrule SCENE {}\n'),
  });
  const uploaded = await page
    .locator('#file')
    .evaluate(async (input) => ({ name: input.files[0].name, text: await input.files[0].text() }));
  await page.route('**/evaluation-route', (route) =>
    route.fulfill({ status: 200, body: 'route-ok' }),
  );
  const routing = await page.evaluate(async () => await (await fetch('/evaluation-route')).text());
  const target = await page.context().newCDPSession(page);
  const { targetInfo } = await target.send('Target.getTargetInfo');
  const nativePath = launch ? `${launch.profile}\\downloads` : `${output}/downloads-swiftshader`;
  const localPath = launch
    ? nativePath.replace(/^C:/i, '/mnt/c').replaceAll('\\', '/')
    : nativePath;
  if (!launch) await mkdir(localPath, { recursive: true });
  if (launch)
    await session.send('Browser.setDownloadBehavior', {
      behavior: 'allowAndName',
      downloadPath: nativePath,
      browserContextId: targetInfo.browserContextId,
      eventsEnabled: true,
    });
  const event = page.waitForEvent('download', { timeout: 5000 });
  await page.evaluate(() => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['native-chrome-download-ok'], { type: 'text/plain' }));
    a.download = 'evaluation.txt';
    a.click();
  });
  const download = await event;
  const failure = await download.failure();
  const reportedPath = await download.path();
  const reportedPathExists =
    !!reportedPath &&
    (await stat(reportedPath).then(
      () => true,
      () => false,
    ));
  const downloaded = reportedPath?.replaceAll('\\', '/').split('/').at(-1);
  const text = launch
    ? await readFile(`${localPath}/${downloaded}`, 'utf8')
    : await readFile(reportedPath, 'utf8');
  return {
    upload: uploaded.name === 'evaluation.mdg' && uploaded.text.includes('startshape'),
    routing: routing === 'route-ok',
    download: {
      filename: download.suggestedFilename(),
      failure,
      reportedPathExists,
      actualContentsMatch: text === 'native-chrome-download-ok',
      needsWindowsPathMapping: !!launch && !reportedPathExists,
      explicitWindowsDownloadDirectory: !!launch,
    },
  };
}
export async function webappSmoke(browser, origin, output) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const started = performance.now();
  try {
    await page.goto(origin);
    await page.waitForFunction(
      () => document.querySelector('#source-state')?.textContent === 'Compiled',
    );
    await page.evaluate(() => {
      for (const [id, value] of Object.entries({
        'trace-resolution': '128',
        'trace-samples': '8',
        'trace-interactions': '8',
        'trace-indirect': 'bvh-normal-maps',
        'trace-reflections': 'photon-mapping',
        'trace-photons': '16384',
      }))
        document.getElementById(id).value = value;
    });
    await page.selectOption('#sample', 'trace-metallic-tendrils.mdg');
    await page.waitForFunction(
      () =>
        document.querySelector('#document-name')?.textContent === 'trace-metallic-tendrils.mdg' &&
        document.querySelector('#source-state')?.textContent === 'Compiled' &&
        document.querySelector('#trace-progress')?.dataset.complete === 'true',
      undefined,
      { timeout: 120000 },
    );
    const stats = await page.locator('#trace-cache').textContent();
    if (!/18052 targets/.test(stats) || !/Photons [1-9]\d* deposits/.test(stats))
      throw Error(`Native webapp photons incomplete: ${stats}`);
    await page.locator('#canvas').screenshot({ path: `${output}/native-webapp-metallic.png` });
    return { complete: true, wallMs: performance.now() - started, stats, errors };
  } finally {
    await page.close();
  }
}
