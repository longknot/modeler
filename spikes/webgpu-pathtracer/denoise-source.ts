// Private optional instrumentation; the default transport module stays untouched.
export const DENOISE_PIXEL = `struct DenoisePixel {
  indirect: vec4<f32>, position: vec4<f32>, normal: vec4<f32>, albedo: vec4<f32>,
}`;
export function validateDenoise(value: unknown): asserts value is boolean {
  if (typeof value !== 'boolean') throw Error('Diffuse denoising must be boolean');
}
export function denoiseSource(original: string, extension: string): string {
  let source = original;
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Denoise source hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace(
    'var previousEvent=0u;',
    `var previousEvent=0u;
  var denoiseDirect=vec3<f32>(0); var denoisePrimary:Surface; var denoiseValid=false; var denoiseTriangle=0xffffffffu;`,
  );
  replace('let h=primaryHits[pixel];', 'let h=primaryHits[pixel]; denoiseTriangle=h.triangle;');
  replace(
    'surface=surfaceAt(hit,origin,direction);',
    'surface=surfaceAt(hit,origin,direction); if (bounce==0u) { denoiseTriangle=hit.triangle; }',
  );
  replace(
    '    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {',
    `    if (bounce==0u) { denoisePrimary=surface; denoiseValid=surface.material==0u && state.options.x>1u; }
    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {`,
  );
  replace(
    'radiance+=directLighting(surface,pixel,state.size.w,bounce,throughput);',
    `let direct=directLighting(surface,pixel,state.size.w,bounce,throughput);
      radiance+=direct; if (bounce==0u) { denoiseDirect=direct; }`,
  );
  replace(
    '  return radiance;',
    '  denoiseRecord(pixel,radiance-denoiseDirect,denoisePrimary,denoiseValid,denoiseTriangle);\n  return radiance;',
  );
  return `${source}\n${DENOISE_PIXEL}\n${extension}`;
}
