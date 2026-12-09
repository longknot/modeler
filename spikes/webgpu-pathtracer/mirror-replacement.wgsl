override GUIDED_REPLACE:bool=false;
override GUIDED_CONNECTIONS:bool=false;
fn replacementPlaneCount()->u32 { return u32(normalConfig.directions[127].w); }
fn replacementPlane(i:u32)->vec4<f32> {
 return vec4<f32>(normalConfig.directions[i].w,normalConfig.directions[i+1u].w,normalConfig.directions[i+2u].w,normalConfig.directions[i+3u].w);
}
fn replacementCovers(triangle:u32)->bool {
 if(!GUIDED_REPLACE || GUIDED_BUDGET==0u || state.lightPosition.w<=EPSILON) { return false; }
 for(var i=0u;i<replacementPlaneCount();i++) {
  let plane=replacementPlane(i*8u);let mirror=replacementPlane(i*8u+4u);
  if(plane.w<0.0) {
   if(GUIDED_CONNECTIONS && triangle==u32(mirror.w) && sphereTargetSupported(plane.xyz,mirror.x)) { return true; }
   continue;
  }
  if(triangle>=u32(replacementPlane(i*8u).w) && triangle<=u32(replacementPlane(i*8u+4u).w)) { return true; }
 }
 return false;
}
fn replacementAtReceiver(receiver:Surface,throughput:vec3<f32>,pixel:u32,imageSample:u32,bounce:u32)->GuidedResult {
 var result=GuidedResult(vec3<f32>(0),0u,0u);
 let count=replacementPlaneCount();
 if(!GUIDED_REPLACE || GUIDED_BUDGET==0u || count==0u || state.lightPosition.w<=EPSILON || bounce+2u>=state.options.x) { return result; }
 for(var i=0u;i<GUIDED_BUDGET;i++) {
  let group=min(u32(random(pixel,imageSample,bounce,80u+i*3u)*f32(count)),count-1u);
  var sample:PlanarLightSample;
  let plane=replacementPlane(group*8u);let mirror=replacementPlane(group*8u+4u);
  let uv=vec2<f32>(random(pixel,imageSample,bounce,81u+i*3u),random(pixel,imageSample,bounce,82u+i*3u));
  if(plane.w<0.0 && GUIDED_CONNECTIONS) { sample=sphereLightConnection(receiver,plane.xyz,mirror.x,u32(mirror.w),uv); }
  else { sample=planarLightSample(offsetOrigin(receiver,receiver.normal),receiver.normal,
   replacementPlane(group*8u),replacementPlane(group*8u+4u),
   vec2<f32>(random(pixel,imageSample,bounce,81u+i*3u),random(pixel,imageSample,bounce,82u+i*3u)),true); }
  result.attempts++;
  if(sample.valid) { result.visible++; result.radiance+=throughput*receiver.albedo/PI*sample.contribution*f32(count); }
 }
 result.radiance/=f32(GUIDED_BUDGET);
 return result;
}
