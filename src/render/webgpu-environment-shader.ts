import { NATIVE_TINT_WGSL } from './color-tints.js';
import { receiveWGSL } from './shadow-wgsl.js';
import type { ShadowMode } from './shadows.js';
import { TEXTURE_WGSL } from './webgpu-textures.js';

/** Private mapped-profile ABI; the default/custom WebGPU shader ABI is unchanged. */
export function environmentShader(textured: boolean, mode?: ShadowMode) {
  const contact = mode === 'contact' ? 'contactFactor(vertex.world)*' : '';
  return `
${receiveWGSL(mode)}
${textured ? TEXTURE_WGSL : ''}
struct State {
 projection:mat4x4<f32>,camera:vec4<f32>,
 lightPositions:array<vec4<f32>,4>,lightColors:array<vec4<f32>,4>,count:vec4<f32>,
 inverseProjection:mat4x4<f32>,sh:array<vec4<f32>,9>,environment:vec4<f32>,
}
@group(0) @binding(0) var<uniform> state:State;
@group(0) @binding(1) var<storage,read> bones:array<mat4x4<f32>>;
@group(0) @binding(2) var environmentMap:texture_2d<u32>;
@group(0) @binding(3) var prefilteredMap:texture_2d_array<u32>;
const PI=3.141592653589793;
fn unit(v:vec3<f32>)->vec3<f32>{let magnitude=length(v);if(magnitude>0.0){return v/magnitude;}return vec3<f32>(0,1,0);}
fn environmentTexel(p:vec2<i32>,size:vec2<i32>,level:i32)->vec3<f32>{
 let point=vec2<i32>(((p.x%size.x)+size.x)%size.x,clamp(p.y,0,size.y-1));
 if(level==0){return bitcast<vec4<f32>>(textureLoad(environmentMap,point,0)).xyz;}
 return bitcast<vec4<f32>>(textureLoad(prefilteredMap,point,level-1,0)).xyz;
}
fn environmentLevel(direction:vec3<f32>,level:i32)->vec3<f32>{
 var longitude=0.0;if(direction.x!=0.0 || direction.z!=0.0){longitude=atan2(direction.z,direction.x);}
 let uv=vec2<f32>(fract(longitude/(2.0*PI)+0.5+state.environment.y/(2.0*PI)),acos(clamp(direction.y,-1.0,1.0))/PI);
 var size=vec2<i32>(textureDimensions(environmentMap));if(level>0){size=vec2<i32>(textureDimensions(prefilteredMap));}
 let point=uv*vec2<f32>(size)-0.5;let lower=vec2<i32>(floor(point));let f=fract(point);
 let top=mix(environmentTexel(lower,size,level),environmentTexel(lower+vec2<i32>(1,0),size,level),f.x);
 let bottom=mix(environmentTexel(lower+vec2<i32>(0,1),size,level),environmentTexel(lower+vec2<i32>(1,1),size,level),f.x);
 return mix(top,bottom,f.y)*state.environment.x;
}
fn reflectionEnvironment(direction:vec3<f32>,roughness:f32)->vec3<f32>{
 let level=clamp(roughness,0.0,1.0)*6.0;let lower=i32(floor(level));
 return mix(environmentLevel(direction,lower),environmentLevel(direction,min(6,lower+1)),fract(level));
}
fn diffuseEnvironment(normal:vec3<f32>)->vec3<f32>{
 let c=cos(state.environment.y);let s=sin(state.environment.y);
 let n=vec3<f32>(normal.x*c-normal.z*s,normal.y,normal.x*s+normal.z*c);
 let basis=array<f32,9>(.2820947918,.4886025119*n.y,.4886025119*n.z,.4886025119*n.x,
 1.0925484306*n.x*n.y,1.0925484306*n.y*n.z,.3153915653*(3.0*n.z*n.z-1.0),
 1.0925484306*n.x*n.z,.5462742153*(n.x*n.x-n.y*n.y));
 var result=vec3<f32>(0);for(var i=0u;i<9u;i++){result+=state.sh[i].xyz*basis[i];}
 return max(result,vec3<f32>(0))*state.environment.x;
}
fn displayEnvironment(linear:vec3<f32>)->vec3<f32>{
 let mapped=vec3<f32>(1)-exp(-max(linear,vec3<f32>(0)));
 return select(1.055*pow(mapped,vec3<f32>(1.0/2.4))-.055,12.92*mapped,mapped<=vec3<f32>(.0031308));
}
struct Vertex {
 @builtin(position) position:vec4<f32>,@location(0) normal:vec3<f32>,@location(1) world:vec3<f32>,
 @location(2) color:vec4<f32>,@location(3) weight:vec4<f32>,
 @location(4) base:vec4<f32>,@location(5) emission:vec4<f32>,@location(6) surface:vec4<f32>,
}
@vertex fn vs(@location(0) position:vec4<f32>,@location(1) normal:vec3<f32>,@location(2) color:vec4<f32>,
 @location(3) weight:vec4<f32>,@location(4) boneIndex:u32,@location(5) base:vec4<f32>,
 @location(6) emission:vec4<f32>,@location(7) surface:vec4<f32>)->Vertex {
 let bone=bones[boneIndex];let world=bone*position;var clip=state.projection*world;clip.z=(clip.z+clip.w)*.5;
 var result:Vertex;result.position=clip;result.world=world.xyz;result.normal=mat3x3<f32>(bone[0].xyz,bone[1].xyz,bone[2].xyz)*normal;
 result.color=color;result.weight=weight;result.base=base;result.emission=emission;result.surface=surface;return result;
}
${NATIVE_TINT_WGSL}
@fragment fn fs(vertex:Vertex,@builtin(front_facing) front:bool)->@location(0) vec4<f32>{
 var normal=unit(vertex.normal);if(!front){normal=-normal;}
 let delta=state.camera.xyz-vertex.world;var view=normal;if(length(delta)>0.0){view=unit(delta);}
 if(dot(normal,view)<0.0){normal=-normal;}
 let resolved=select(nativeTint(vertex.color.rgb,vertex.weight.zw),vertex.base.xyz,vertex.surface.w>0.5);
 let base=${textured ? 'sampleBaseColor(resolved,vertex.weight.xy)' : 'resolved'};
 let metal=vertex.emission.w;let transmission=vertex.surface.y;let ior=vertex.surface.z;
 let opaque=mix(vec3<f32>(vertex.base.w),base,metal);let glass=pow((ior-1.0)/(ior+1.0),2.0);
 let f0=mix(opaque,vec3<f32>(glass),transmission);
 let f=f0+(vec3<f32>(1)-f0)*pow(1.0-clamp(dot(normal,view),0.0,1.0),5.0);
 let diffuse=(1.0-metal)*(1.0-transmission)*(vec3<f32>(1)-f)*base;
 let transmitted=(1.0-metal)*transmission*(vec3<f32>(1)-f)*base;
 let reflected=reflectionEnvironment(unit(reflect(-view,normal)),1.0-vertex.surface.x);
 var radiance=clamp(vertex.emission.xyz,vec3<f32>(0),vec3<f32>(1e6))+diffuse*diffuseEnvironment(normal)+f*reflected;
 if(transmission>0.0){
  let refracted=refract(-view,normal,select(ior,1.0/ior,front));
  if(dot(refracted,refracted)<1e-12){radiance+=transmitted*reflected;}
  else{radiance+=transmitted*environmentLevel(unit(refracted),0);}
 }
 for(var i=0u;i<u32(state.count.x);i++){
  let d=state.lightPositions[i].xyz-vertex.world;let distanceSquared=dot(d,d);
  let lightDirection=d/sqrt(max(distanceSquared,1e-12));
  radiance+=diffuse/PI*max(dot(normal,lightDirection),0.0)*${mode === 'pcss' ? 'visibility(i,vertex.world,normal)*' : ''}clamp(state.lightColors[i].xyz,vec3<f32>(0),vec3<f32>(1e6))/max(distanceSquared,1e-6);
 }
 let alpha=select(clamp(1.0+vertex.color.a,0.0,1.0),1.0,vertex.surface.w>0.5);
 return vec4<f32>(${contact}displayEnvironment(radiance),alpha);
}
@vertex fn backgroundVertex(@builtin(vertex_index) index:u32)->@builtin(position) vec4<f32>{
 let p=array<vec2<f32>,3>(vec2<f32>(-1,-1),vec2<f32>(3,-1),vec2<f32>(-1,3));return vec4<f32>(p[index],1,1);
}
@fragment fn backgroundFragment(@builtin(position) position:vec4<f32>)->@location(0) vec4<f32>{
 let uv=position.xy/state.count.yz;let ndc=vec2<f32>(2.0*uv.x-1.0,1.0-2.0*uv.y);
 let near=state.inverseProjection*vec4<f32>(ndc,-1,1);let far=state.inverseProjection*vec4<f32>(ndc,1,1);
 return vec4<f32>(displayEnvironment(environmentLevel(unit(far.xyz/far.w-near.xyz/near.w),0)),1);
}
`;
}
export const WEBGPU_ENVIRONMENT_SHADER = environmentShader(false);
export const WEBGPU_TEXTURE_SHADER = environmentShader(true);
