import { oneBounceSource } from './diffuse-source.js';
import { mirrorDiagnosticSource } from './mirror-diagnostic.js';
import replacement from './mirror-replacement.wgsl?raw';
import guided from './normal-guided.wgsl?raw';
import planarSampleCode from './planar-sample.wgsl?raw';
import sphereConnection from './sphere-connection.wgsl?raw';
// Keep the transport's checked assignment hook distinct from a helper declaration.
const planarSample = planarSampleCode.replace('let surface=surfaceAt', 'let surface = surfaceAt');
/** Shared transport: terminal diffuse summaries or bounded mirror proposals. */
export function normalMapSource(original: string, extension: string): string {
  let source = oneBounceSource(original);
  source = source.replace(
    'var seenDiffuse=false;',
    'var seenDiffuse=false; var guideReceiver:Surface; var guideThroughput=vec3<f32>(0);',
  );
  const scatterHook = 'if (surface.material==0u) { seenDiffuse=true; }';
  if (source.split(scatterHook).length !== 2) throw Error('Guided receiver hook changed');
  source = source.replace(
    scatterHook,
    `${scatterHook}
    if(surface.material==0u) { guideReceiver=surface; guideThroughput=throughput;
      let replacement=replacementAtReceiver(surface,throughput,pixel,state.size.w,bounce);
      radiance+=replacement.radiance;
    }`,
  );
  const hook = 'surface=surfaceAt(hit,origin,direction);';
  if (source.split(hook).length !== 2) throw Error('Normal-map diffuse hook changed');
  return mirrorDiagnosticSource(
    `${source.replace(
      hook,
      `${hook}
      if (!GUIDED_REPLACE && seenDiffuse && previousEvent==0u && surface.material==1u && (normalConfig.more.w&512u)!=0u) {
        let guide=normalGuidedAtHit(hit.triangle,surface,guideReceiver,guideThroughput,pixel,state.size.w,bounce);
        radiance+=guide.radiance;
      }
      if (seenDiffuse && previousEvent==0u && surface.material==0u && (normalConfig.more.w&512u)==0u) {
        let cached=normalMapAtSurface(hit.triangle,surface,origin,direction,pixel,state.size.w,bounce);
        if (cached.w>0.0) { radiance+=throughput*cached.xyz; break; }
      }`,
    )}\n${extension}\n${guided}\n${planarSample}\n${replacement}\n${sphereConnection}`,
  );
}
