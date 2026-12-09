override USE_PHOTONS:bool=false;
override MESH_PHOTONS:bool=false;
override UNIFIED_MIRRORS:bool=false;
override CAUSTICS_ONLY:bool=false;
@group(2) @binding(0) var<storage,read> photonCache:array<vec4<f32>>;
fn photonBucket(cell:vec3<i32>,buckets:u32)->u32 {
  return hash(u32(cell.x)^hash(u32(cell.y))^hash(u32(cell.z)*0x9e3779b9u))&(buckets-1u);
}
fn photonBankReference(surface:Surface,bank:u32)->vec3<f32>{
  let header=photonCache[bank];let radius=header.x;let inverseCell=photonCache[bank+1u].z;let buckets=u32(header.z);
  if(header.w==0.0){return vec3<f32>(0);}
  let base=vec3<i32>(floor(surface.position*inverseCell));let offset=bank+u32(photonCache[bank+1u].x);
  var sum=vec3<f32>(0);
  for(var z=-1;z<=1;z++){for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let cell=base+vec3<i32>(x,y,z);let bucket=photonCache[bank+2u+photonBucket(cell,buckets)];
    for(var j=0u;j<u32(bucket.y);j++){
      let at=offset+(u32(bucket.x)+j)*3u;let position=photonCache[at].xyz;
      // Exact cell comparison also prevents duplicate contributions on hash collisions.
      if(any(vec3<i32>(i32(photonCache[at].w),i32(photonCache[at+1u].w),i32(photonCache[at+2u].w))!=cell)){continue;}
      let delta=position-surface.position;let distance=length(delta);
      if(distance>=radius || dot(photonCache[at+1u].xyz,surface.normal)<0.95){continue;}
      if(abs(dot(delta,surface.normal))>max(0.0004,0.1*distance)){continue;}
      sum+=photonCache[at+2u].xyz*(1.0-distance/radius);
    }
  }}}
  return sum*(3.0/(PI*radius*radius));
}

override INDEXED_GATHER:bool=false;
override CACHE_PRIMARY_GATHER:bool=false;
override FIXED_PHOTON_CAMERA:bool=false;
@group(0) @binding(7) var<storage,read_write> photonViews:array<vec4<f32>>;
fn photonBank(surface:Surface,bank:u32)->vec3<f32>{
  if(!INDEXED_GATHER || photonCache[bank+1u].w==0.0){return photonBankReference(surface,bank);}
  let header=photonCache[bank];if(header.w==0.0){return vec3<f32>(0);}
  let radius=header.x;let radiusSquared=radius*radius;
  let base=vec3<i32>(floor(surface.position*photonCache[bank+1u].z));
  let offset=bank+u32(photonCache[bank+1u].x);let groups=bank+u32(photonCache[bank+1u].w);var sum=vec3<f32>(0);
  for(var z=-1;z<=1;z++){for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let cell=base+vec3<i32>(x,y,z);let bucket=photonCache[bank+2u+photonBucket(cell,u32(header.z))];
    for(var group=0u;group<u32(bucket.w);group++){
      let at=groups+(u32(bucket.z)+group)*2u;let entry=photonCache[at];
      if(any(vec3<i32>(entry.xyz)!=cell)){continue;}
      for(var j=0u;j<u32(photonCache[at+1u].x);j++){
        let p=offset+(u32(entry.w)+j)*3u;let delta=photonCache[p].xyz-surface.position;
        let d2=dot(delta,delta);
        if(d2>=radiusSquared || dot(photonCache[p+1u].xyz,surface.normal)<0.95){continue;}
        let distance=sqrt(d2);
        if(abs(dot(delta,surface.normal))>max(0.0004,0.1*distance)){continue;}
        sum+=photonCache[p+2u].xyz*(1.0-distance/radius);
      }
    }
  }}}
  return sum*(3.0/(PI*radiusSquared));
}
fn photonIrradianceLimited(surface:Surface,maximum:u32)->vec3<f32>{
  if(maximum==0u){return vec3<f32>(0);}
  if(photonCache[0].w>=0.0){return photonBank(surface,0u);}
  var sum=vec3<f32>(0);
  for(var depth=0u;depth<min(maximum,4u);depth++){sum+=photonBank(surface,u32(photonCache[1][depth]));}
  return sum;
}
fn photonIrradiance(surface:Surface)->vec3<f32>{return photonIrradianceLimited(surface,4u);}
fn photonDepthBudget(prefix:u32)->u32{
  if(!MESH_PHOTONS){return 1u;}
  if(state.options.x<=prefix+2u){return 0u;}
  return min(4u,state.options.x-prefix-2u);
}
fn photonGathered(surface:Surface,pixel:u32,sampleIndex:u32,maximum:u32)->vec3<f32>{
  if(CACHE_PRIMARY_GATHER){return photonViews[(sampleIndex%4u)*state.size.x*state.size.y+pixel].xyz;}
  return photonIrradianceLimited(surface,maximum);
}
@compute @workgroup_size(8,8) fn cachePrimaryPhotons(@builtin(global_invocation_id) id:vec3<u32>){
  let columns=(state.size.x+63u)/64u;
  let xy=id.xy+vec2<u32>((state.size.w%columns)*64u,(state.size.w/columns)*8u);
  if(xy.x>=state.size.x || xy.y>=state.size.y){return;}
  let pixel=xy.y*state.size.x+xy.x;let at=id.z*state.size.x*state.size.y+pixel;
  photonViews[at]=vec4<f32>(0);let receiver=firstDiffuse(cameraRay(xy,pixel,id.z));
  if(receiver.found){photonViews[at]=vec4<f32>(photonIrradianceLimited(receiver.surface,photonDepthBudget(receiver.depth)),1);}
}
// Profile gathering only; capturePrimary writes the fixed primary surfaces separately.
@compute @workgroup_size(8,8) fn profilePhotonGather(@builtin(global_invocation_id) id:vec3<u32>){
  if(id.x>=state.size.x || id.y>=state.size.y){return;}
  let pixel=id.y*state.size.x+id.x;let hit=primaryHits[pixel];photonViews[pixel]=vec4<f32>(0);
  if(hit.position.w==0.0 || hit.albedo.w!=0.0){return;}
  let surface=Surface(hit.position.xyz,hit.normal.xyz,hit.geometric,hit.albedo.xyz,hit.normal.w!=0.0,0u);
  photonViews[pixel]=vec4<f32>(photonIrradianceLimited(surface,photonDepthBudget(0u)),1);
}
