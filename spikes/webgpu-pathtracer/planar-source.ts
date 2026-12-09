import { oneBounceSource } from './diffuse-source.js';
/** Replace only first diffuse -> supported planar mirror -> emitter, after any camera delta prefix. */
export function planarSource(original: string, oneBounce = false): string {
  let source = oneBounce ? oneBounceSource(original) : original;
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Planar source hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace(
    'var previousEvent=0u;',
    'var previousEvent=0u; var planarFirst=0xffffffffu; var planarNext=false; var planarRadiance=vec3<f32>(0);',
  );
  replace(
    'if (emitter.w>0.0) { radiance+=throughput*emitter.xyz; break; }',
    `if(emitter.w>0.0){
   let eligible=planarFirst!=0xffffffffu&&bounce==planarFirst+2u&&planarNext;
   if(eligible){if(!USE_PLANAR){let value=throughput*emitter.xyz;radiance+=value;planarRadiance+=value;}}
   else{radiance+=throughput*emitter.xyz;}break;
 }`,
  );
  replace(
    'surface=surfaceAt(hit,origin,direction);',
    'surface=surfaceAt(hit,origin,direction); if(planarFirst!=0xffffffffu&&bounce==planarFirst+1u){planarNext=surface.material==1u&&isPlanarMirror(hit.triangle);}',
  );
  replace(
    '    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {',
    `    if(surface.material==0u&&planarFirst==0xffffffffu){
      planarFirst=bounce;
      if(USE_PLANAR&&bounce+2u<state.options.x){
        let value=throughput*surface.albedo/PI*planarGathered(surface,pixel,state.size.w);
        radiance+=value;planarRadiance+=value;
      }
    }
    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {`,
  );
  replace(
    '  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);',
    '  jitter=cameraSampleOffset(2u,sampleIndex%4u);\n  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);',
  );
  replace('  return radiance;', '  if(PLANAR_ONLY){radiance=planarRadiance;}\n  return radiance;');
  return source;
}
