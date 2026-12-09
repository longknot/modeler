override USE_PLANAR:bool=false;
override CACHE_PLANAR:bool=false;
override PLANAR_ONLY:bool=false;
override PLANAR_LIGHT_SAMPLES:u32=4u;
@group(2) @binding(0) var<storage,read> planarData:array<vec4<f32>>;
@group(0) @binding(7) var<storage,read_write> planarViews:array<vec4<f32>>;
fn isPlanarMirror(triangle:u32)->bool{
 for(var m=0u;m<u32(planarData[0].x);m++){let p=1u+m*3u;if(triangle>=u32(planarData[p].w)&&triangle<=u32(planarData[p+1u].w)){return true;}}
 return false;
}
fn planarIrradiance(surface:Surface,pixel:u32,camera:u32)->vec3<f32>{
 let geometric=select(-surface.geometricNormal,surface.geometricNormal,surface.frontFacing);
 let origin=surface.position+geometric*(4.0*EPSILON);var total=vec3<f32>(0);
 let side=u32(sqrt(f32(PLANAR_LIGHT_SAMPLES)));
 for(var m=0u;m<u32(planarData[0].x);m++){
  let p=1u+m*3u;let stream=hash(pixel^hash(camera+17u)^hash(m+91u));
  let rotation=vec2<f32>(random(stream,0u,0u,6u),random(stream,0u,0u,7u));
  for(var sample=0u;sample<PLANAR_LIGHT_SAMPLES;sample++){
   let uv=fract((vec2<f32>(f32(sample%side),f32(sample/side))+0.5)/f32(side)+rotation);
   let connection=planarLightSample(origin,surface.normal,planarData[p],planarData[p+1u],uv,true);
   if(connection.valid){total+=connection.contribution/f32(PLANAR_LIGHT_SAMPLES);}
  }
 }
 return total;
}
fn planarGathered(surface:Surface,pixel:u32,sampleIndex:u32)->vec3<f32>{
 if(CACHE_PLANAR){return planarViews[(sampleIndex%4u)*state.size.x*state.size.y+pixel].xyz;}
 return planarIrradiance(surface,pixel,sampleIndex%4u);
}
@compute @workgroup_size(8,8) fn cachePlanarLighting(@builtin(global_invocation_id) id:vec3<u32>){
 let columns=(state.size.x+63u)/64u;
 let xy=id.xy+vec2<u32>((state.size.w%columns)*64u,(state.size.w/columns)*8u);
 if(xy.x>=state.size.x||xy.y>=state.size.y){return;}
 let pixel=xy.y*state.size.x+xy.x;let at=id.z*state.size.x*state.size.y+pixel;
 planarViews[at]=vec4<f32>(0);let receiver=firstDiffuse(cameraRay(xy,pixel,id.z));
 if(receiver.found){planarViews[at]=vec4<f32>(planarIrradiance(receiver.surface,pixel,id.z),1);}
}
