import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, mkdtemp, readFile, realpath, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchTestBrowser } from './browser-session.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
const workspace = await mkdtemp(join(tmpdir(), 'modeler-npm-release-'));
const artifacts = join(workspace, 'artifacts');
const consumer = join(workspace, 'consumer');
await mkdir(artifacts);
await mkdir(consumer);
assert.ok(process.env.npm_execpath, 'Run via npm run test:package');
const npm = (args, cwd) =>
  execFileSync(process.execPath, [process.env.npm_execpath, ...args], {
    cwd,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
    env: {
      ...process.env,
      NODE_PATH: '',
      npm_config_cache: join(tmpdir(), 'modeler-release-npm-cache'),
    },
  });
// prepack intentionally executes: this verifies the normal release lifecycle.
const output = npm(['pack', '--json', '--pack-destination', artifacts], root);
const jsonStart = output.lastIndexOf('\n[');
const [packed] = JSON.parse(jsonStart < 0 ? output : output.slice(jsonStart + 1));
const tarball = join(artifacts, packed.filename);
const sha256 = createHash('sha256')
  .update(await readFile(tarball))
  .digest('hex');
console.log(`[API-R036] Tarball: ${tarball}\nSHA256: ${sha256}`);
assert.equal(packed.name, pkg.name);
assert.equal(packed.version, pkg.version);
const browserScripts = ['modeler.js', 'modeler.umd.js'];
const paths = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' }).trim().split('\n');
for (const path of paths) {
  assert.ok(!path.split('/').includes('..'), `Unsafe archive path: ${path}`);
  assert.match(
    path,
    /^package\/(?:dist\/|package\.json$|README\.md$|LICENSE$)/,
    `Unexpected archive file: ${path}`,
  );
}
for (const path of [
  'README.md',
  'LICENSE',
  'dist/THIRD_PARTY_NOTICES.txt',
  ...browserScripts.map((name) => `dist/${name}`),
  'dist/modeler.umd.cjs',
  'dist/modeler.umd.cjs.map',
  ...Object.values(pkg.exports)
    .flatMap((entry) => [entry.import, `${entry.import}.map`, entry.types, `${entry.types}.map`])
    .map((path) => path.replace(/^\.\//, '')),
]) {
  assert.ok(paths.includes(`package/${path}`), `Missing packed file: ${path}`);
}
console.log(
  '[API-R035] Archive contains all entrypoints, browser assets, declarations, maps and licenses.',
);
await writeFile(join(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
npm(
  [
    'install',
    tarball,
    '--ignore-scripts',
    '--no-audit',
    '--no-fund',
    '--registry=https://registry.npmjs.org/',
  ],
  consumer,
);
const installed = join(consumer, 'node_modules/@longknot/modeler');
assert.equal((await lstat(installed)).isSymbolicLink(), false);
assert.equal(await realpath(installed), installed);
const actual = JSON.parse(await readFile(join(installed, 'package.json'), 'utf8'));
assert.equal(actual.name, pkg.name);
assert.equal(actual.version, pkg.version);
assert.equal(actual.private === true, false);
assert.equal(actual.jsdelivr, './dist/modeler.js');
assert.equal(actual.unpkg, actual.jsdelivr);
assert.deepEqual(actual.publishConfig, {
  access: 'public',
  registry: 'https://registry.npmjs.org/',
});
console.log('[API-R034] Installed public-registry metadata and version match.');
for (const path of paths.filter((p) => /\.c?js\.map$/.test(p))) {
  const map = JSON.parse(await readFile(join(installed, path.slice('package/'.length)), 'utf8'));
  for (const source of map.sources) {
    assert.doesNotMatch(source, /(?:^|\/)(?:polygon-clipping|splaytree|robust-predicates)(?:\/|$)/);
  }
}
const clippingModel = `startshape S
rule S { MOVETO {} LINETO(SECTION) {z 1} }
rule SECTION = difference(profile(A),profile(B))
rule A { VERTEX {} VERTEX {x 2} VERTEX {x 2 y 2} VERTEX {y 2} CLOSE CAP }
rule B { VERTEX {x .5 y .5} VERTEX {x 1.5 y .5} VERTEX {x 1.5 y 1.5} VERTEX {x .5 y 1.5} CLOSE }`;
const importTest = `
import assert from 'node:assert/strict';
import {VERSION, compileModel, compileGeometry, exportGLB, createModeler, createModelerAsync, attachOrbitControls} from '@longknot/modeler';
import {parse} from '@longknot/modeler/language';
import {createWebGL2Backend, createWebGPUBackend, createWebGPUPathTracerBackend} from '@longknot/modeler/render';
import {parseSceneManifest} from '@longknot/modeler/scene';
import {loadFont} from '@longknot/modeler/fonts';
assert.equal(VERSION, ${JSON.stringify(pkg.version)});
for (const fn of [createModeler,createModelerAsync,attachOrbitControls,parse,createWebGL2Backend,createWebGPUBackend,createWebGPUPathTracerBackend,parseSceneManifest,loadFont]) assert.equal(typeof fn,'function');
assert.equal(parse('startshape S\\nrule S { BALL { s .2 } }').ok,true);
assert.equal(parse('rule {').ok,false);
const bound = compileModel('startshape S\\nrule S {}\\nrule T {FRAME {x 1}}\\nrule POINT = position(T)\\nrule LAND {BALL {}}');
assert.equal(bound.ok,true);
const {model} = bound;
assert.equal(model.track('POINT').value.sampleTime(0).position[0],1);
const terrain = model.surface('LAND').value;
assert.ok(terrain.raycast({origin:[0,0,3],direction:[0,0,-1]}));
assert.equal(model.sample().geometry.positions.length,0);
model.dispose();
assert.throws(()=>terrain.getGeometry(),{code:'API-E001'});
console.log('[API-R080] Installed ESM queried unused definitions without a canvas.');
const clipped = compileGeometry(${JSON.stringify(clippingModel)});
assert.equal(clipped.ok,true);
assert.equal(clipped.geometry.positions.length/12,32);
const snapshot = compileGeometry('startshape S\\nrule S { BALL["orb"] { s .2 } }');
assert.equal(snapshot.ok,true);
assert.equal(snapshot.anchors[0].name,'orb');
assert.equal(new DataView(exportGLB(snapshot.geometry).buffer).getUint32(0,true),0x46546c67);
console.log('[API-R038] Installed ESM compiled and exported a GLB in Node.');
console.log('All five ESM entrypoints and valid/malformed parsing passed.');
`;
await writeFile(join(consumer, 'imports.mjs'), importTest);
console.log(
  execFileSync(process.execPath, ['imports.mjs'], {
    cwd: consumer,
    encoding: 'utf8',
    env: { ...process.env, NODE_PATH: '' },
  }).trim(),
);
const types = `
import { VERSION, compileModel, type CompiledModel, type AttachedView, type ModelTrack, type ModelSurface, compileGeometry, exportGLB, type CompileGeometryOptions, type CompileGeometryResult, createModeler, createModelerAsync, type AsyncModelerOptions, type AsyncModelerView, attachOrbitControls, type ModelerView } from '@longknot/modeler';
import { parse } from '@longknot/modeler/language';
import { createWebGL2Backend, createWebGPUBackend, createWebGPUPathTracerBackend } from '@longknot/modeler/render';
import { parseSceneManifest } from '@longknot/modeler/scene';
import { loadFont, type FontResource } from '@longknot/modeler/fonts';
const version: string = VERSION;
declare const canvas: HTMLCanvasElement;
const bound = compileModel('startshape S',{params:{Count:3}});
if (bound.ok) {
  const model:CompiledModel = bound.model;
  const result = model.attach({element:canvas});
  if (result.ok) {
    const attached:AttachedView = result.value;
    attachOrbitControls(attached,canvas);
    attached.setLiveParams({Lift:1});
    // @ts-expect-error attached views have no compile operation
    attached.compile('');
    // @ts-expect-error compile-time inputs are fixed
    attached.setParams({});
    attached.dispose();
  }
  // @ts-expect-error sample options cannot override compilation inputs
  model.sample({params:{}});
  const track=model.track('ROUTE');
  const terrain=model.surface('LAND');
  if(track.ok && terrain.ok){
    const path:ModelTrack=track.value;
    const ground:ModelSurface=terrain.value;
    const frame=path.sampleTime(1);
    if(frame) ground.closestPoint(frame.position);
  }
  model.dispose();
}
const view: ModelerView = createModeler({ element: canvas });
const raster: AsyncModelerOptions = { element: canvas, backend: 'auto', images: { Tile: {width:1,height:1,data:new Uint8Array(4)} } };
const ready: Promise<AsyncModelerView> = createModelerAsync(raster);
const environmentMap = { width: 1, height: 1, pixels: new Float32Array([1, 2, 3]) };
void createModelerAsync({ ...raster, environmentMap });
void createModeler({ element:canvas, environmentMap });
void createWebGL2Backend(canvas, {environmentMap});
const options: CompileGeometryOptions = { time: 0 };
const result: CompileGeometryResult = compileGeometry('', options);
if (result.ok) {
  const anchors: readonly import('@longknot/modeler').Anchor[] = result.anchors;
  void anchors;
} else {
  const anchors: null = result.anchors;
  void anchors;
}
const glbs: Uint8Array[] = [exportGLB(result.ok ? result.geometry : view.getGeometry()), view.exportGLB()];
void glbs;
const detach: () => void = attachOrbitControls(view, canvas);
const font: FontResource = { outline: () => [] };
void [version,view,detach,font,parse(''),parseSceneManifest('{}'),loadFont(new ArrayBuffer(0)),createWebGL2Backend,createWebGPUBackend,createWebGPUPathTracerBackend];
`;
await writeFile(join(consumer, 'consumer.ts'), types);
for (const mode of ['NodeNext', 'Bundler']) {
  const config = {
    compilerOptions: {
      target: 'ES2022',
      module: mode === 'NodeNext' ? mode : 'ESNext',
      moduleResolution: mode,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'],
      types: [],
      strict: true,
      skipLibCheck: false,
      noEmit: true,
    },
    files: ['consumer.ts'],
  };
  await writeFile(join(consumer, 'tsconfig.json'), JSON.stringify(config));
  try {
    execFileSync(
      process.execPath,
      [join(root, 'node_modules/typescript/bin/tsc'), '-p', consumer],
      { cwd: consumer, encoding: 'utf8' },
    );
  } catch (error) {
    process.stderr.write(error.stdout ?? '');
    throw error;
  }
  console.log(`[API-R036] Strict ${mode} consumer types passed (types:[], skipLibCheck:false).`);
}
const umd = await readFile(join(installed, 'dist/modeler.umd.cjs'));
assert.match(umd.toString('utf8'), /\/\/# sourceMappingURL=modeler\.umd\.cjs\.map\s*$/);
const assets = new Map([
  [
    '/modeler.umd.cjs.map',
    ['application/json', await readFile(join(installed, 'dist/modeler.umd.cjs.map'))],
  ],
]);
for (const name of browserScripts) {
  const script = await readFile(join(installed, 'dist', name));
  assert.ok(script.equals(umd), `${name} differs from modeler.umd.cjs`);
  assets.set(`/${name}`, ['text/javascript', script]);
  assets.set(`/${name}.html`, [
    'text/html',
    `<canvas width="128" height="128"></canvas><script src="./${name}"></script>`,
  ]);
}
const server = createServer((request, response) => {
  const asset = assets.get(request.url);
  response.writeHead(asset ? 200 : 404, { 'content-type': asset?.[0] ?? 'text/plain' });
  response.end(asset?.[1] ?? 'Not found');
});
let session;
try {
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', accept);
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  session = await launchTestBrowser({
    environment: { ...process.env, MODELER_BROWSER: 'swiftshader' },
  });
  for (const name of browserScripts) {
    const page = await session.browser.newPage();
    try {
      await verifyBrowserScript(page, origin, name);
    } finally {
      await page.close();
    }
  }
  console.log(`VERIFIED ${tarball}\nSHA256 ${sha256}`);
} finally {
  try {
    await session?.close();
  } finally {
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function verifyBrowserScript(page, origin, name) {
  const response = await fetch(`${origin}/${name}`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /javascript/);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`${origin}/${name}.html`);
  const result = await page.evaluate(async (model) => {
    const compiledModel = Modeler.compileModel(`startshape WORLD
duration 2
rule DRIVER fps 1 {FRAME {y -.8} FRAME {y 1.6}}
rule GUIDE {FRAME {x -2} FRAME {x 4}}
rule SLIDER = connect(DRIVER,GUIDE,1)
rule WORLD : SLIDER { BALL["slider"] {s .3 R 1 G .5 B .1} }`);
    if (!compiledModel.ok) throw Error(JSON.stringify(compiledModel.diagnostics));
    const owner = compiledModel.model;
    const canvases = [document.createElement('canvas'), document.createElement('canvas')];
    const views = canvases.map((element) => {
      const result = owner.attach({ element });
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
      result.value.setCamera({ position: [0, 0, 4], target: [0, 0, 0] });
      return result.value;
    });
    try {
      const [left, right] = views;
      right.seek(0.25);
      const capture = () =>
        views.map((v, i) => {
          v.resize(256, 192);
          const gl = canvases[i].getContext('webgl2');
          const pixels = new Uint8Array(256 * 192 * 4);
          gl.readPixels(0, 0, 256, 192, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
          if (gl.getError() !== gl.NO_ERROR || new Set(new Uint32Array(pixels.buffer)).size < 2)
            throw Error('Empty attached view');
          return canvases[i].toDataURL();
        });
      const first = capture();
      left.seek(0.5);
      const next = capture();
      const position = owner.track('SLIDER').value.sampleTime(0.5).position;
      if (
        Math.abs(position[0] + 1) > 1e-5 ||
        Math.abs(left.getAnchor('slider').position[0] - position[0]) > 1e-5
      )
        throw Error('Timed query differs from view pose');
      if (first[0] === next[0] || first[1] !== next[1])
        throw Error('Views did not seek independently');
      left.seek(0);
      if (capture().some((png, i) => png !== first[i])) throw Error('Nonrepeatable attached view');
    } finally {
      for (const v of views) v.dispose();
      owner.dispose();
    }
    const layout = await Modeler.compileGeometryAsync(
      'startshape S\nrule S { ANCHOR["spawn"] {z 3} }',
    );
    if (!layout.ok || layout.anchors[0]?.position[2] !== 3 || layout.geometry.positions.length)
      throw Error('Installed UMD failed to sample a standalone anchor');
    const clipped = Modeler.compileGeometry(model);
    if (!clipped.ok || clipped.geometry.positions.length / 12 !== 32)
      throw Error('Installed UMD failed to extrude the clipped profile');
    const canvas = document.querySelector('canvas');
    const view = Modeler.createModeler({ element: canvas });
    try {
      const source = `startshape S
rule S {
  LINETO { x .5 y .5 R 1 G .4 B .1 }
  LINETO { x .5 y -.5 R 1 G .4 B .1 }
  LINETO { x -.5 y -.5 R 1 G .4 B .1 }
  LINETO { x -.5 y .5 R 1 G .4 B .1 }
  LINETO { x .5 y .5 R 1 G .4 B .1 }
}`;
      const compiled = view.compile(source);
      if (!compiled.ok) throw Error(JSON.stringify(compiled.diagnostics));
      const snapshot = Modeler.compileGeometry(source);
      if (!snapshot.ok) throw Error(JSON.stringify(snapshot.diagnostics));
      const glb = Modeler.exportGLB(snapshot.geometry);
      const posed = view.exportGLB();
      if (
        new DataView(glb.buffer).getUint32(0, true) !== 0x46546c67 ||
        glb.length !== posed.length ||
        !glb.every((value, i) => value === posed[i])
      )
        throw Error('Installed UMD geometry and current pose GLBs differ');
      const gl = canvas.getContext('webgl2');
      const pixels = new Uint8Array(canvas.width * canvas.height * 4);
      gl.readPixels(0, 0, canvas.width, canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      let colored = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i] > 30 && pixels[i] > pixels[i + 1] * 1.5 && pixels[i] > pixels[i + 2] * 2)
          colored++;
      }
      return { version: Modeler.VERSION, colored, error: gl.getError() };
    } finally {
      view.dispose();
    }
  }, clippingModel);
  assert.equal(result.version, pkg.version);
  assert.ok(result.colored > 20, `No visible geometry: ${JSON.stringify(result)}`);
  assert.equal(result.error, 0);
  const technology = await page.evaluate(async () => {
    const element = document.createElement('canvas');
    const images = { Tile: { width: 1, height: 1, data: new Uint8Array([255, 210, 120, 255]) } };
    const view = await Modeler.createModelerAsync({ element, images });
    try {
      const result = view.compile(`startshape S
material METAL { metallicity 1 }
material GOLD : METAL { basecolor .95 .59 .18 texture "Tile" }
rule S { BALL { material GOLD } }`);
      if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
      return view.technology;
    } finally {
      view.dispose();
    }
  });
  assert.ok(['webgpu', 'webgl2'].includes(technology));
  console.log(
    `[API-R045] [API-R046] Installed UMD compiled a textured named material on ${technology}.`,
  );
  for (const backend of ['webgl2', technology === 'webgpu' ? 'webgpu' : 'auto']) {
    const sky = await page.evaluate(async (backend) => {
      const element = document.createElement('canvas');
      const environmentMap = { width: 1, height: 1, pixels: new Float32Array([0, 0, 2]) };
      const view = await Modeler.createModelerAsync({ element, backend, environmentMap });
      try {
        const result = view.compile('startshape S\nrule S { BALL { material { metallicity 1 } } }');
        if (!result.ok) throw Error(JSON.stringify(result.diagnostics));
        const bitmap = await createImageBitmap(await view.exportPNG(32, 32));
        const ctx = new OffscreenCanvas(32, 32).getContext('2d');
        ctx.drawImage(bitmap, 0, 0);
        bitmap.close();
        return [...ctx.getImageData(0, 0, 1, 1).data];
      } finally {
        view.dispose();
      }
    }, backend);
    assert.ok(sky[0] === 0 && sky[2] > 230, `Installed HDR panorama on ${backend}`);
    console.log(`[API-R047] Installed UMD rendered the HDR panorama on ${backend}`);
  }
  assert.deepEqual(errors, []);
  console.log(
    `[API-R036] Installed ${name} compiled/rendered ${result.colored} colored pixels; disposed; GL_NO_ERROR (software browser).`,
  );
}
