import type { RasterEffects } from './effects.js';

export function auxiliaryGLSL(settings: RasterEffects) {
  return Object.keys(settings.auxiliary)
    .map(
      (name) => `
 uniform highp sampler2D auxImage_${name};
 vec4 aux_${name}(vec2 uv){return textureLod(auxImage_${name},uv,0.);}`,
    )
    .join('\n');
}
function auxiliaryWGSL(settings: RasterEffects, post: boolean) {
  return Object.keys(settings.auxiliary)
    .map(
      (name, i) => `
 @group(${post ? 0 : 2}) @binding(${(post ? 4 : 2) + i}) var auxImage_${name}: texture_2d<f32>;
 fn aux_${name}(uv:vec2<f32>)->vec4<f32>{return textureSampleLevel(auxImage_${name},effectSampler,uv,0.);}`,
    )
    .join('\n');
}
function scalar(v: number) {
  return v.toExponential();
}
export function effectGLSL(effects?: RasterEffects) {
  if (!effects) return '';
  const m = effects.mirror;
  return (
    auxiliaryGLSL(effects) +
    (m
      ? `
 uniform bool uReflected;
 uniform highp sampler2D uReflection;
 const vec4 mirrorPlane=vec4(${m.plane.map(scalar).join(',')});
 bool reflectionPass(){return uReflected;}
 float planeDistance(vec3 world){return dot(mirrorPlane,vec4(world,1.));}
 vec4 planarReflection(vec3 world,vec2 offset){
   vec4 clip=uPMatrix*vec4(world,1.);
   if(uReflected||clip.w==0.)return vec4(0.);
   vec2 uv=clip.xy/clip.w*.5+.5+vec2(offset.x,-offset.y);
   return vec4(textureLod(uReflection,uv,${scalar(m.roughness * 5)}).rgb,${scalar(m.strength)});
 }
 vec4 reflectSurface(vec4 color,vec3 normal){
   if(abs(planeDistance(vWorldPosition))<=.0001 && abs(dot(normal,mirrorPlane.xyz))>=.999){
     vec4 bounce=planarReflection(vWorldPosition,vec2(0.));
     return vec4(mix(color.rgb,bounce.rgb,bounce.a),color.a);
   }
   return color;
 }`
      : '')
  );
}
export function effectWGSL(effects?: RasterEffects) {
  if (!effects) return '';
  const m = effects.mirror;
  return `@group(2) @binding(0) var effectSampler:sampler;${auxiliaryWGSL(effects, false)}${
    m
      ? `
 @group(2) @binding(1) var reflectionImage:texture_2d<f32>;
 const mirrorPlane=vec4<f32>(${m.plane.map(scalar).join(',')});
 fn reflectionPass()->bool{return state.count.y>0.;}
 fn planeDistance(world:vec3<f32>)->f32{return dot(mirrorPlane,vec4<f32>(world,1.));}
 fn planarReflection(world:vec3<f32>,offset:vec2<f32>)->vec4<f32>{
   let clip=state.projection*vec4<f32>(world,1.);
   if(reflectionPass()||clip.w==0.){return vec4<f32>(0.);}
   let uv=clip.xy/clip.w*vec2<f32>(.5,-.5)+vec2<f32>(.5)+offset;
   return vec4<f32>(textureSampleLevel(reflectionImage,effectSampler,uv,${scalar(m.roughness * 5)}).rgb,${scalar(m.strength)});
 }
 fn reflectSurface(color:vec4<f32>,world:vec3<f32>,normal:vec3<f32>)->vec4<f32>{
   if(abs(planeDistance(world))<=.0001 && abs(dot(normal,mirrorPlane.xyz))>=.999){
     let bounce=planarReflection(world,vec2<f32>(0.));
     return vec4<f32>(mix(color.rgb,bounce.rgb,bounce.a),color.a);
   }
   return color;
 }`
      : ''
  }`;
}

export const POST_VERTEX = `#version 300 es
void main(){
 vec2 uv=vec2(gl_VertexID==1?2.:0.,gl_VertexID==2?2.:0.);
 gl_Position=vec4(uv*2.-1.,0.,1.);
}`;
export function postGLSL(settings: RasterEffects) {
  return `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uScene;
uniform highp sampler2D uDepth;
uniform float uTime;
uniform vec2 uSize;
out vec4 outColor;
vec4 sceneColor(vec2 uv,float lod){return textureLod(uScene,vec2(uv.x,1.-uv.y),lod);}
float sceneDepth(vec2 uv){return textureLod(uDepth,vec2(uv.x,1.-uv.y),0.).r;}
${auxiliaryGLSL(settings)}
${settings.post}
void main(){
 vec2 uv=gl_FragCoord.xy/uSize;
 outColor=postProcess(vec2(uv.x,1.-uv.y),uSize,uTime);
}`;
}
const screenVertex = `
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4<f32>{
 let p=vec2<f32>(f32((i<<1u)&2u),f32(i&2u));
 return vec4<f32>(p*2.-vec2<f32>(1.),0.,1.);
}
@group(0) @binding(0) var image:texture_2d<f32>;
@group(0) @binding(1) var effectSampler:sampler;
`;
export const MIP_SHADER = `${screenVertex}
@fragment fn fs(@builtin(position) p:vec4<f32>)->@location(0) vec4<f32>{
 let size=max(textureDimensions(image)/2u,vec2<u32>(1u));
 return textureSampleLevel(image,effectSampler,p.xy/vec2<f32>(size),0.);
}`;
export function postWGSL(settings: RasterEffects, msaa: boolean) {
  return `${screenVertex}
@group(0) @binding(2) var depthImage:${msaa ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
${
  settings.withInputs
    ? `struct ModelerPostState { time:f32, modelerInputs:array<vec4<f32>,16>, }
@group(0) @binding(3) var<uniform> postState:ModelerPostState;`
    : '@group(0) @binding(3) var<uniform> postTime:f32;'
}
fn sceneColor(uv:vec2<f32>,lod:f32)->vec4<f32>{return textureSampleLevel(image,effectSampler,uv,lod);}
fn sceneDepth(uv:vec2<f32>)->f32{
 let size=vec2<i32>(textureDimensions(depthImage));
 return textureLoad(depthImage,clamp(vec2<i32>(uv*vec2<f32>(size)),vec2<i32>(0),size-vec2<i32>(1)),0);
}
${auxiliaryWGSL(settings, true)}
${settings.post}
@fragment fn fs(@builtin(position) p:vec4<f32>)->@location(0) vec4<f32>{
 let size=vec2<f32>(textureDimensions(image));
 return postProcess(p.xy/size,size,${settings.withInputs ? 'postState.time' : 'postTime'});
}`;
}
