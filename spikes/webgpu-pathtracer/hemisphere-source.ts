/** Checked hooks keep default transport byte-for-byte unchanged. */
export function hemisphereCamera(source: string) {
  const hook = '  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);';
  if (source.split(hook).length !== 2) throw Error('Hemisphere camera hook changed');
  return source.replace(hook, `  jitter=cameraSampleOffset(2u,sampleIndex%4u);\n${hook}`);
}
export function hemisphereCenterCamera(source: string) {
  const camera = hemisphereCamera(source);
  const hook = 'jitter=cameraSampleOffset(2u,sampleIndex%4u);';
  if (camera.split(hook).length !== 2) throw Error('Hemisphere center camera hook changed');
  return camera.replace(hook, 'jitter=vec2<f32>(0.5);');
}
export function hemisphereSource(original: string) {
  const hook = '    if (bounce+1u==state.options.x) { break; }';
  if (
    original.split(hook).length !== 2 ||
    original.split('var previousEvent=0u;').length !== 2 ||
    original.split('  return radiance;').length !== 2
  )
    throw Error('Hemisphere transport hook changed');
  const source = hemisphereCamera(original)
    .replace(
      'var previousEvent=0u;',
      'var previousEvent=0u; var hemisphereContribution=vec3<f32>(0);',
    )
    .replace(
      hook,
      `    if(surface.material==0u) {
      if(bounce+1u<state.options.x && hemisphereViews[pixel].w==f32(bounce+1u)) {
        let at=pixel+select(0u,state.size.x*state.size.y,HEMISPHERE_ISOLATE);
        hemisphereContribution=throughput*surface.albedo/PI*hemisphereViews[at].xyz;
        radiance+=hemisphereContribution;
      }
      break;
    }
${hook}`,
    )
    .replace(
      '  return radiance;',
      '  return select(radiance,hemisphereContribution,HEMISPHERE_ISOLATE);',
    );
  return `${source}\noverride HEMISPHERE_ISOLATE:bool=false;\n@group(0) @binding(7) var<storage,read_write> hemisphereViews:array<vec4<f32>>;`;
}
/** Share the exact existing world-cache kernel without its camera-view entry points. */
export function hemispherePhotonSource(source: string) {
  const end = source.indexOf('fn photonGathered(');
  if (end < 0) throw Error('Hemisphere photon kernel hook changed');
  return source.slice(0, end);
}

/** Entry points with writable compute buffers and read-only graphics buffers are separate modules. */
export function hemisphereModules(shared: string, shaders: string) {
  const vertexAt = shaders.indexOf('struct HemiVertex');
  const readAt = shaders.indexOf('fn hemiReadFace');
  const bakeAt = shaders.indexOf('@compute @workgroup_size(64) fn lightHemiPatches');
  const basisAt = shaders.indexOf('fn hemiBasis');
  if (Math.min(vertexAt, readAt, bakeAt, basisAt) < 0)
    throw Error('Hemisphere shader sections changed');
  return {
    compute: shared + shaders.slice(0, vertexAt) + shaders.slice(readAt),
    raster: (shared + shaders.slice(0, bakeAt) + shaders.slice(basisAt, readAt)).replaceAll(
      'var<storage,read_write> hemi',
      'var<storage,read> hemi',
    ),
  };
}

/** Replace integration only; retain the exact shared budget/photon/isolate finalization. */
export function hemispherePyramidModules(
  original: { compute: string; raster: string },
  pyramid: string,
) {
  const vertexAt = pyramid.indexOf('@vertex fn hemiPyramidVertex');
  const begin = '  let size=hemiParameters.batch.z;var count=0u;';
  const end = '  value*=PI/f32(count);';
  const at = original.compute.indexOf(begin);
  const after = original.compute.indexOf(end, at);
  if (vertexAt < 0 || original.compute.split(begin).length !== 2 || after < 0)
    throw Error('Pyramid hemisphere integration hook changed');
  const integration = `  let size=hemiParameters.batch.z;
  let base=vec2<u32>(id.x%hemiParameters.atlas.x,id.x/hemiParameters.atlas.x)*size;
  for(var i=0u;i<size*size;i++){
   let sample=hemiPyramidGrid.samples[i];
   let cell=textureLoad(hemiAtlas,vec2<i32>(base+vec2<u32>(i%size,i/size)),0);
   value+=cell.rgb*sample.w;
   if(hemiParameters.extra.z!=0u&&cell.a<0.0){value+=hemiSecondary(hit,hemiPyramidBasis(hit.normal.xyz)*sample.xyz)*sample.w;}
  }`;
  return {
    compute:
      original.compute.slice(0, at) +
      integration +
      original.compute.slice(after + end.length) +
      pyramid.slice(0, vertexAt),
    raster: original.raster + pyramid,
  };
}

/** Visibility-only alternative; clone shared logic without changing raster module strings. */
export function hemisphereRayModule(
  original: { compute: string; raster: string },
  pyramid: string,
  shaders: string,
  rays: string,
) {
  const checked = (source: string, hook: string) => {
    if (source.split(hook).length !== 2) throw Error('Hemisphere ray hook changed');
    return source.indexOf(hook);
  };
  const closestAt = checked(original.compute, 'fn hemiClosest(');
  const secondaryAt = checked(original.compute, 'fn hemiSecondary(');
  const surfaceAt = checked(original.compute, 'fn hemiSurface(');
  const closest = original.compute
    .slice(closestAt, secondaryAt)
    .replace('fn hemiClosest(', 'fn hemiRayClosest(')
    .replace(
      'hemiTriangleDistance(p,origin,direction,0.0)',
      'hemiTriangleDistance(p,origin,direction,1e-6)',
    );
  if (!closest.includes('direction,1e-6)')) throw Error('Ray edge allowance hook changed');
  const origin =
    ' let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,direction)>=0.0)*4.0*EPSILON;';
  const first = ' let first=hemiClosest(origin,direction);';
  const secondarySource = original.compute.slice(secondaryAt, surfaceAt);
  checked(secondarySource, origin);
  checked(secondarySource, first);
  const secondary = secondarySource
    .replace(
      'fn hemiSecondary(hit:HemiReceiver,direction:vec3<f32>)',
      'fn hemiRaySecondary(hit:HemiReceiver,direction:vec3<f32>,origin:vec3<f32>,first:HemiQuery)',
    )
    .replace(origin, '')
    .replace(first, ' ');
  const colorAt = checked(shaders, ' if(piece.a.w!=0.0){return HemiFragment');
  const colorEnd = checked(shaders, '\n@fragment fn hemiFragment(');
  const color = shaders
    .slice(colorAt, colorEnd)
    .replace(
      'HemiFragment(vec4<f32>(0,0,0,select(1.0,-1.0,piece.normal.w==1.0)),depthValue)',
      'vec4<f32>(0,0,0,select(1.0,-1.0,piece.normal.w==1.0))',
    )
    .replace('HemiFragment(vec4<f32>(value,1),depthValue)', 'vec4<f32>(value,1)');
  if (color.includes('HemiFragment') || color.includes('depthValue'))
    throw Error('Ray color hook changed');
  const finalizeAt = checked(
    original.compute,
    '  photonViews[state.size.x*state.size.y+index]=vec4<f32>(value,0);',
  );
  const finalizeEnd = checked(original.compute, '\n }\n photonViews[index]');
  const vertexAt = checked(pyramid, '@vertex fn hemiPyramidVertex');
  checked(rays, '// HEMI_RAY_FINALIZE');
  return `${
    original.compute + pyramid.slice(0, vertexAt) + closest + secondary
  }\nfn hemiRayColor(receiverIndex:u32,pieceIndex:u32)->vec4<f32>{\n let piece=hemiPatches[pieceIndex];\n${color}${rays.replace('// HEMI_RAY_FINALIZE', original.compute.slice(finalizeAt, finalizeEnd))}`;
}
