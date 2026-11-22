import { oneBounceSource } from './diffuse-source.js';
export function probeSource(original: string): string {
  const source = oneBounceSource(original);
  const hook =
    '    if (bounce+1u==state.options.x || (seenDiffuse && surface.material==0u)) { break; }';
  if (source.split(hook).length !== 2) throw Error('Surface probe source hook changed');
  return source.replace(
    hook,
    `    if(bounce==0u && surface.material==0u && state.options.x>1u) {
      let cached=probeIrradiance(surface);
      if(cached.w>0.0) { radiance+=surface.albedo/PI*cached.xyz; break; }
    }
${hook}`,
  );
}
