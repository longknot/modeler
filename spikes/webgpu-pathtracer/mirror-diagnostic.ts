import shader from './mirror-diagnostic.wgsl?raw';
export function mirrorDiagnosticSource(original: string) {
  let source = original;
  const replace = (from: string, to: string) => {
    if (source.split(from).length !== 2) throw Error(`Mirror diagnostic hook changed: ${from}`);
    source = source.replace(from, to);
  };
  replace(
    'var previousEvent=0u;',
    `var previousEvent=0u;
  var mirrorDepth=0u; var lastMirrorTriangle=0xffffffffu; var ordinaryMirrorHit=false; var targetedMirrorHit=false;
  var ordinaryMirrorLight=vec3<f32>(0); var targetedMirrorLight=vec3<f32>(0);`,
  );
  replace(
    'guideReceiver=surface; guideThroughput=throughput;',
    'guideReceiver=surface; guideThroughput=throughput; if(MIRROR_VIEW!=0u || GUIDED_REPLACE || SUPPRESS_MIRROR_CHAINS || SUPPRESS_UNTARGETED_MIRRORS) { mirrorDepth=0u; }',
  );
  replace(
    'radiance+=guide.radiance;',
    `radiance+=guide.radiance;
        if(MIRROR_VIEW!=0u) { targetedMirrorLight+=guide.radiance; targetedMirrorHit=targetedMirrorHit || guide.visible>0u; }`,
  );
  replace(
    'radiance+=replacement.radiance;',
    `radiance+=replacement.radiance;
    if(MIRROR_VIEW!=0u) { targetedMirrorLight+=replacement.radiance; targetedMirrorHit=targetedMirrorHit || replacement.visible>0u; }`,
  );
  replace(
    'surface=surfaceAt(hit,origin,direction);',
    'surface=surfaceAt(hit,origin,direction); if(GUIDED_REPLACE && surface.material==1u) { lastMirrorTriangle=hit.triangle; }',
  );
  replace(
    'if (emitter.w>0.0) { radiance+=throughput*emitter.xyz; break; }',
    `if (emitter.w>0.0) {
          let suppressed=seenDiffuse && ((mirrorDepth==1u && (SUPPRESS_UNTARGETED_MIRRORS || replacementCovers(lastMirrorTriangle))) || (SUPPRESS_MIRROR_CHAINS && mirrorDepth>=2u));
          if(!suppressed && MIRROR_VIEW!=0u && seenDiffuse && mirrorDepth==1u && any(emitter.xyz>vec3<f32>(0))) {
            ordinaryMirrorHit=true; ordinaryMirrorLight+=throughput*emitter.xyz;
          }
          if(!suppressed) { radiance+=throughput*emitter.xyz; } break;
        }`,
  );
  replace(
    'previousEvent=scatter.event;',
    'if((MIRROR_VIEW!=0u || GUIDED_REPLACE || SUPPRESS_MIRROR_CHAINS || SUPPRESS_UNTARGETED_MIRRORS) && seenDiffuse && scatter.event==1u) { mirrorDepth++; }\n    previousEvent=scatter.event;',
  );
  replace(
    '  return radiance;',
    '  radiance=mirrorDiagnosticOutput(radiance,ordinaryMirrorLight,targetedMirrorLight,ordinaryMirrorHit,targetedMirrorHit);\n  return radiance;',
  );
  return `${source}\noverride SUPPRESS_MIRROR_CHAINS:bool=false;\noverride SUPPRESS_UNTARGETED_MIRRORS:bool=false;\n${shader}`;
}
