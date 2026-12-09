import { oneBounceSource } from './diffuse-source.js';
/** Optional exact path-class substitution; original transport source stays unchanged. */
export function photonSource(original: string, oneBounce = false): string {
  let source = oneBounce ? oneBounceSource(original) : original;
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Photon source hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace(
    'var previousEvent=0u;',
    'var previousEvent=0u; var photonFirst=0xffffffffu; var photonMirrorCount=0u; var photonChainValid=true; var causticRadiance=vec3<f32>(0);',
  );
  replace(
    'if (emitter.w>0.0) { radiance+=throughput*emitter.xyz; break; }',
    `if (emitter.w>0.0) {
          let eligible=photonFirst!=0xffffffffu && photonChainValid && photonMirrorCount>=1u && photonMirrorCount<=select(1u,4u,MESH_PHOTONS) && bounce==photonFirst+photonMirrorCount+1u;
          if (eligible) {
            if (!USE_PHOTONS) { let value=throughput*emitter.xyz; radiance+=value; causticRadiance+=value; }
          } else { radiance+=throughput*emitter.xyz; }
          break;
        }`,
  );
  replace(
    '    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {',
    `    if (surface.material==0u && photonFirst==0xffffffffu) {
      photonFirst=bounce;
      if(USE_PHOTONS && bounce+2u<state.options.x) {
        let value=throughput*surface.albedo/PI*photonGathered(surface,pixel,state.size.w,photonDepthBudget(bounce));
        radiance+=value; causticRadiance+=value;
      }
    }
    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {`,
  );
  // Classify only the immediate lighting-side hit after the first diffuse receiver.
  replace(
    'surface=surfaceAt(hit,origin,direction);',
    'surface=surfaceAt(hit,origin,direction); if(photonFirst!=0xffffffffu && bounce>photonFirst && photonChainValid) { let tag=triangles[hit.triangle].a.normal.w; if(tag==3.0||(UNIFIED_MIRRORS&&tag==1.0)){photonMirrorCount++;}else{photonChainValid=false;} }',
  );

  replace(
    '  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);',
    '  if(FIXED_PHOTON_CAMERA){jitter=cameraSampleOffset(2u,sampleIndex%4u); }\n  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);',
  );
  replace(
    '  return radiance;',
    '  if (CAUSTICS_ONLY) { radiance=causticRadiance; }\n  return radiance;',
  );
  return source;
}
