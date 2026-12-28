import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const dir = resolve(process.argv[2]);
assert.equal(JSON.parse(readFileSync(resolve(dir, 'package.json'))).version, '3.4.0');
const files = new Map();
function add(path, body, type = 'text/javascript') {
  const bytes = gzipSync(body);
  files.set(path, { type, bytes });
  console.log(path, body.length, bytes.length);
}
for (const name of ['js', 'wasm'])
  add(
    `/manifold.${name}`,
    readFileSync(resolve(dir, `manifold.${name}`)),
    name === 'wasm' ? 'application/wasm' : undefined,
  );
const entry = resolve('spikes/manifold-wasm/demand.mjs');
for (const [path, input] of [
  ['/bridge.js', 'spikes/manifold-wasm/adapter.mjs'],
  ['/modeler.js', entry],
]) {
  let redirected = false;
  const output = await build({
    entryPoints: [input],
    bundle: true,
    format: 'esm',
    minify: true,
    write: false,
    plugins: [
      {
        name: 'spike',
        setup(b) {
          b.onResolve({ filter: /^\.\/solids\/index\.js$/ }, (args) => {
            if (args.importer.endsWith('/geometry/index.ts')) {
              redirected = true;
              return { path: entry };
            }
          });
          b.onResolve({ filter: /^node:assert\/strict$/ }, () => ({
            path: 'assert',
            namespace: 'shim',
          }));
          b.onLoad({ filter: /.*/, namespace: 'shim' }, () => ({
            contents: `function check(ok,msg){if(!ok)throw Error(msg||'Unsupported fixture')} check.equal=(a,b)=>check(a===b);export default check;`,
          }));
        },
      },
    ],
  });
  assert.equal(redirected, path === '/modeler.js');
  add(path, output.outputFiles[0].contents);
}
add('/', Buffer.from('<!doctype html><title>CSG spike</title>'), 'text/html');
const server = createServer((req, res) => {
  const file = files.get(req.url === '/blocked' ? '/' : req.url.split('?')[0]);
  if (!file) {
    res.writeHead(404).end();
    return;
  }
  if (req.url === '/blocked') res.setHeader('Content-Security-Policy', "script-src 'self'");
  res.writeHead(200, {
    'Content-Type': file.type,
    'Content-Encoding': 'gzip',
    'Cache-Control': 'no-store',
  });
  res.end(file.bytes);
});
await new Promise((ok, fail) => server.once('error', fail).listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}/`;
const fixtures = ['flange', 'manifold', 'shadows'].map((name) =>
  readFileSync(`test/fixtures/models/solid-${name}.mdg`, 'utf8'),
);
const ordinary = 'startshape MAIN\nrule MAIN { BALL {} }';
const unused = `${ordinary}\nrule UNUSED = solid(MAIN)\n`;
const assets = ['bridge.js', 'manifold.js', 'manifold.wasm'];
let browser;
async function fresh(path = '') {
  const page = await browser.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url().slice(url.length)));
  await page.goto(url + path);
  await page.evaluate(async () => {
    const api = await import('./modeler.js');
    window.run = async (source, mode) => {
      const { result, backend, ...times } = await api.compile(source, mode);
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
      return { backend, ...times, triangles: result.geometry.positions.length / 12 };
    };
  });
  requests.length = 0;
  return { page, requests };
}
try {
  browser = await chromium.launch();
  console.log(browser.version());
  for (let i = 0; i < 5; i++) {
    const { page, requests } = await fresh();
    for (const source of [ordinary, unused])
      assert.equal((await page.evaluate((s) => window.run(s), source)).backend, 'none');
    assert.deepEqual(requests, []);
    const cold = await page.evaluate((s) => window.run(s), fixtures[0]);
    assert.equal(cold.backend, 'manifold');
    assert.deepEqual([...requests].sort(), assets);
    const warm = [];
    for (const source of fixtures) {
      const output = await page.evaluate((s) => window.run(s), source);
      assert(output.triangles > 0);
      warm.push(output);
    }
    assert.equal(cold.triangles, warm[0].triangles);
    assert.deepEqual(
      warm.map((r) => r.triangles),
      [984, 388, 80],
    );
    assert.deepEqual([...requests].sort(), assets);
    console.log(JSON.stringify({ cold, warm }));
    await page.close();
  }
  const { page, requests } = await fresh();
  const native = await page.evaluate((s) => window.run(s, 'native'), fixtures[0]);
  assert.equal(native.backend, 'native');
  assert.deepEqual(requests, []);
  const parallel = await page.evaluate(
    ([a, b, c]) => Promise.all([window.run(a), window.run(b), window.run(c)]),
    [fixtures[0], fixtures[2], ordinary],
  );
  assert.deepEqual(
    parallel.map((r) => r.backend),
    ['manifold', 'manifold', 'none'],
  );
  assert.deepEqual(requests.sort(), assets);
  console.log({ native, parallel });
  await page.close();
  for (const [mbps, latency] of [
    [10, 80],
    [1.5, 150],
  ]) {
    for (let i = 0; i < 3; i++) {
      const session = await fresh();
      const cdp = await session.page.context().newCDPSession(session.page);
      await cdp.send('Network.enable');
      await cdp.send('Network.emulateNetworkConditions', {
        offline: false,
        latency,
        downloadThroughput: mbps * 125000,
        uploadThroughput: mbps * 125000,
      });
      const cold = await session.page.evaluate((s) => window.run(s), fixtures[0]);
      assert.equal(cold.triangles, parallel[0].triangles);
      assert.deepEqual(session.requests.sort(), assets);
      console.log(JSON.stringify({ mbps, latency, cold }));
      await session.page.close();
    }
  }
  const blocked = await fresh('blocked');
  await assert.rejects(
    blocked.page.evaluate((s) => window.run(s), fixtures[2]),
    /wasm|abort|compile/i,
  );
  assert.equal(
    (await blocked.page.evaluate((s) => window.run(s, 'native'), fixtures[2])).backend,
    'native',
  );
  console.log('CSP blocked WASM, native available');
  await blocked.page.close();
  const retry = await fresh();
  await retry.page.route('**/manifold.wasm', (route) =>
    route.fulfill({ status: 503, body: 'offline' }),
  );
  await assert.rejects(
    retry.page.evaluate((s) => window.run(s), fixtures[0]),
    /wasm|abort|fetch|compile/i,
  );
  assert.equal((await retry.page.evaluate((s) => window.run(s), ordinary)).backend, 'none');
  assert.equal(
    (await retry.page.evaluate((s) => window.run(s, 'native'), fixtures[2])).backend,
    'native',
  );
  await retry.page.unroute('**/manifold.wasm');
  assert.equal((await retry.page.evaluate((s) => window.run(s), fixtures[0])).backend, 'manifold');
  assert.deepEqual(retry.requests.sort(), [...assets, 'manifold.wasm']);
  console.log('Recovered', retry.requests);
  await retry.page.close();
  const missing = await fresh();
  await missing.page.route('**/manifold.js', (route) =>
    route.fulfill({ status: 503, body: 'offline' }),
  );
  await assert.rejects(
    missing.page.evaluate((s) => window.run(s), fixtures[2]),
    /import|module|fetch/i,
  );
  await missing.page.unroute('**/manifold.js');
  assert.equal(
    (await missing.page.evaluate((s) => window.run(s), fixtures[2])).backend,
    'manifold',
  );
  assert(missing.requests.includes('manifold.js?retry=1'));
  console.log('JS recovered', missing.requests);
  await missing.page.close();
} finally {
  await browser?.close();
  server.close();
}
