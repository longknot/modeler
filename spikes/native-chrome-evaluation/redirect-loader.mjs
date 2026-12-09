// Redirect only the existing launch helper, never any test or renderer implementation.
const original = new URL('../webgpu-pathtracer/browser-harness.mjs', import.meta.url).href;
const replacement = new URL('./native-harness.mjs', import.meta.url).href;
export async function resolve(specifier, context, nextResolve) {
  const result = await nextResolve(specifier, context);
  return result.url === original ? { ...result, url: replacement } : result;
}
