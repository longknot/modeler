export const PHOTON_SHADER = `
override PHOTON_MAPPING:bool=false;
override PHOTON_DEPTH:u32=4u;
fn photonSupportedMirror(primitive:u32)->bool{
 if(!PHOTON_MAPPING || primitive>=u32(reflectionTargets[1].z)){return false;}
 let base=u32(reflectionTargets[1].y);return reflectionTargets[base+primitive/4u][primitive%4u]>0.0;
}
fn photonBucket(cell:vec3<i32>,buckets:u32)->u32{
 return hash(u32(cell.x)^hash(u32(cell.y))^hash(u32(cell.z)*0x9e3779b9u))&(buckets-1u);
}
fn photonIrradiance(surface:Surface,maximum:u32)->vec3<f32>{
 if(!PHOTON_MAPPING || maximum==0u || reflectionTargets[0].w==0.0){return vec3<f32>(0);}
 let h=reflectionTargets[0];let base=vec3<i32>(floor(surface.position*h.y));let offset=u32(reflectionTargets[1].x);var sum=vec3<f32>(0);
 for(var z=-1;z<=1;z++){for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
 let cell=base+vec3<i32>(x,y,z);let bucket=reflectionTargets[2u+photonBucket(cell,u32(h.z))];
 for(var j=0u;j<u32(bucket.y);j++){
  let p=offset+4u*(u32(bucket.x)+j);let position=reflectionTargets[p];
  if(position.w>f32(maximum) || any(vec3<i32>(reflectionTargets[p+3u].xyz)!=cell)){continue;}
  let delta=position.xyz-surface.position;let d2=dot(delta,delta);
  if(d2>=h.x*h.x || dot(reflectionTargets[p+1u].xyz,surface.normal)<.95){continue;}
  let distance=sqrt(d2);if(abs(dot(delta,surface.normal))>max(.0004,.1*distance)){continue;}
  sum+=reflectionTargets[p+2u].xyz*(1.0-distance/h.x);
 }
 }}}
 return sum*(3.0/(PI*h.x*h.x));
}
fn photonLighting(surface:Surface,diffuse:vec3<f32>,bounce:u32)->vec3<f32>{
 if(!PHOTON_MAPPING || state.options.x<=bounce+2u){return vec3<f32>(0);}
 return diffuse/PI*photonIrradiance(surface,min(PHOTON_DEPTH,state.options.x-bounce-2u));
}
fn photonSuppressed(seen:bool,second:bool,covered:bool,depth:u32)->bool{
 return PHOTON_MAPPING && seen && !second && covered && depth>0u && depth<=PHOTON_DEPTH;
}
`;
export function photonBakeShader(shared: string): string {
  return `${shared
    .slice(0, shared.indexOf('fn trace('))
    .replace('var<storage,read> reflectionTargets', 'var<storage,read_write> reflectionTargets')}
fn bakePhotonSupported(primitive:u32)->bool{
 let base=1u+u32(reflectionTargets[0].x)*4u;
 return primitive<state.size.z && reflectionTargets[base+primitive/4u][primitive%4u]>0.0;
}
fn photonUnit(u:f32,v:f32)->vec3<f32>{let z=1.0-2.0*u;let r=sqrt(max(0.0,1.0-z*z));let a=2.0*PI*v;return vec3<f32>(r*cos(a),r*sin(a),z);}
@compute @workgroup_size(64) fn bakePhotons(@builtin(global_invocation_id) id:vec3<u32>){
 let header=reflectionTargets[0];let index=state.size.w+id.x;let count=u32(header.x);let lights=u32(state.environment.w);
 if(index>=u32(header.z) || id.x>=4096u || count==0u || lights==0u){return;}
 let output=u32(header.w)+index*3u;
 reflectionTargets[output]=vec4<f32>(0);reflectionTargets[output+1u]=vec4<f32>(0);reflectionTargets[output+2u]=vec4<f32>(0);
 let pick=random(index,0u,0u,1000u)*header.y;var low=0u;var high=count-1u;
 for(var search=0u;search<24u;search++){if(low>=high){break;}let mid=(low+high)/2u;if(pick<reflectionTargets[1u+mid*4u].w){high=mid;}else{low=mid+1u;}}
 let selectedOffset=1u+low*4u;let info=reflectionTargets[selectedOffset];let a=reflectionTargets[selectedOffset+1u];
 var point=vec3<f32>(0);var normal=vec3<f32>(0);
 if(info.y>.5){normal=photonUnit(random(index,0u,0u,1001u),random(index,0u,0u,1002u));point=a.xyz+a.w*normal;}
 else{let b=reflectionTargets[selectedOffset+2u].xyz;let c=reflectionTargets[selectedOffset+3u].xyz;let root=sqrt(random(index,0u,0u,1001u));let v=random(index,0u,0u,1002u);point=a.xyz*(1.0-root)+b*(root*(1.0-v))+c*(root*v);normal=normalize(cross(b-a.xyz,c-a.xyz));}
 let light=min(u32(random(index,0u,0u,1003u)*f32(lights)),lights-1u);let source=state.lights[light];
 var origin=source.xyz;var emitterNormal=vec3<f32>(0);
 if(source.w>EPSILON){emitterNormal=photonUnit(random(index,0u,0u,1004u),random(index,0u,0u,1005u));origin+=source.w*emitterNormal;}
 let delta=point-origin;let d2=dot(delta,delta);if(d2<=EPSILON*EPSILON){return;}var direction=normalize(delta);
 let targetCosine=dot(normal,-direction);if(info.y>.5 && targetCosine<=0.0){return;}
 var emitter=1.0;if(source.w>EPSILON){emitter=4.0*max(dot(emitterNormal,direction),0.0);}
 if(emitter<=0.0){return;}
 var previous=0.0;if(low>0u){previous=reflectionTargets[selectedOffset-4u].w;}
 let probability=(info.w-previous)/header.y;
 var flux=max(state.powers[light].xyz,vec3<f32>(0))*(f32(lights)*emitter*info.z*abs(targetCosine)/(f32(u32(header.z))*probability*d2));
 var hit=closest(origin,direction,1e20);
 if(hit.triangle!=u32(info.x) || hit.triangle==0xffffffffu || length(origin+direction*hit.distance-point)>max(4.0*EPSILON,2e-5*sqrt(d2)) || emitterHit(origin,direction,hit.distance,light).w<hit.distance){return;}
 for(var depth=1u;depth<=PHOTON_DEPTH;depth++){
  var surface=surfaceAt(hit,origin,direction);flux*=surfaceWeights(surface,hit.triangle,direction).mirror;
  direction=mirrorDirection(surface,direction);origin=offsetOrigin(surface,direction);hit=closest(origin,direction,1e20);
  if(hit.triangle==0xffffffffu || emitterHit(origin,direction,hit.distance,0xffffffffu).w<hit.distance){return;}
  surface=surfaceAt(hit,origin,direction);let weights=surfaceWeights(surface,hit.triangle,direction);
  if(any(weights.diffuse>vec3<f32>(0))){reflectionTargets[output]=vec4<f32>(surface.position,f32(depth));reflectionTargets[output+1u]=vec4<f32>(surface.normal,0);reflectionTargets[output+2u]=vec4<f32>(flux,0);return;}
  if(!bakePhotonSupported(hit.triangle)){return;}
 }
}
`;
}
