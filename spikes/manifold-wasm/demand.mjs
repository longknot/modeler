import * as native from '../../src/geometry/solids/index.ts';
// Browser spike. The build redirects only geometry/index.ts's solid imports here.
import { compileGeometry } from '../../src/index.ts';

// Chromium remembers rejected imports. Give only a failed module one
// alternate URL on the next explicit attempt, bounded for long-lived tabs.
function lazyModule(path) {
  const url = new URL(path, import.meta.url);
  return async () => {
    try {
      return await import(url.href);
    } catch (error) {
      url.searchParams.set('retry', '1');
      throw error;
    }
  };
}
const adapterModule = lazyModule('./bridge.js');
const manifoldModule = lazyModule('./manifold.js');
let pending;
let factory;
// Request all three assets together, independent of the JS module waterfall.
async function binary() {
  const response = await fetch(new URL('./manifold.wasm', import.meta.url), {
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw Error(`Manifold WASM returned HTTP ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}
export function preload() {
  if (!pending) {
    pending = Promise.all([adapterModule(), manifoldModule(), binary()])
      .then(async ([{ bridge }, { default: Module }, wasmBinary]) => {
        const wasm = await Module({ wasmBinary });
        wasm.setup();
        factory = () => bridge(wasm);
      })
      .catch((error) => {
        pending = undefined;
        throw error;
      });
  }
  return pending;
}

// Scope selection and allocations to one synchronous pass. Never hold the
// current backend across an await or mutate it when a download completes.
let current;
function call(key, ...args) {
  if (!current) throw Error('Outside compilation');
  current.used = true;
  if (current.mode === 'native') return native[key](...args);
  if (!factory) {
    current.needsLoad = true;
    return { ok: false, diagnostics: [{ code: 'GEO-E010', message: 'Waiting for solid backend' }] };
  }
  current.session ??= factory();
  const method = { prepareSolid: 'prepare', combineSolids: 'combine', solidBuffers: 'buffers' }[
    key
  ];
  return { ok: true, value: current.session[method](...args) };
}
export const prepareSolid = (...args) => call('prepareSolid', ...args);
export const combineSolids = (...args) => call('combineSolids', ...args);
export const solidBuffers = (...args) => call('solidBuffers', ...args);

function pass(source, mode) {
  const prior = current;
  const context = { mode };
  current = context;
  try {
    const result = compileGeometry(source);
    return { result, backend: context.used ? mode : 'none', needsLoad: context.needsLoad };
  } finally {
    current = prior;
    context.session?.dispose();
  }
}
export async function compile(source, mode = 'manifold') {
  if (mode !== 'native' && mode !== 'manifold') throw Error('Unknown backend');
  const start = performance.now();
  let attempt = pass(source, mode);
  let loadMs = 0;
  if (attempt.needsLoad) {
    const t = performance.now();
    await preload();
    loadMs = performance.now() - t;
    attempt = pass(source, mode);
  }
  return {
    result: attempt.result,
    backend: attempt.backend,
    loadMs,
    totalMs: performance.now() - start,
  };
}
