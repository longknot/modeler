import { NATIVE_TINT_WGSL } from './color-tints.js';
import { effectWGSL } from './effect-shaders.js';
import type { RasterEffects } from './effects.js';
import { receiveWGSL } from './shadow-wgsl.js';
import type { ShadowMode } from './shadows.js';
import { STUDIO_WGSL } from './studio.js';
import { TEXTURE_WGSL } from './webgpu-textures.js';
/** SPEC-0590 storage-table binding ABI; canonical OpenGL clip depth converts in vs. */
export function phongShader(
  materials: boolean,
  textured = false,
  mode?: ShadowMode,
  surfaceShader?: string,
  effects?: RasterEffects,
  surfaceInputs = false,
  triangleGroup?: number,
) {
  const lookup = triangleGroup !== undefined;
  const materialInput = lookup
    ? ', @builtin(vertex_index) vertexIndex:u32'
    : ', @location(5) base:vec4<f32>, @location(6) emission:vec4<f32>, @location(7) surface:vec4<f32>';
  const contact = mode === 'contact' ? 'contactFactor(vertex.world)*' : '';
  return `
${receiveWGSL(mode)}
struct State {
  projection: mat4x4<f32>, camera: vec4<f32>,
  lightPositions: array<vec4<f32>,4>, lightColors: array<vec4<f32>,4>, count: vec3<f32>, time: f32,
  ${surfaceInputs ? 'modelerInputs: array<vec4<f32>,16>,' : ''}
}
@group(0) @binding(0) var<uniform> state: State;
@group(0) @binding(1) var<storage,read> bones:array<mat4x4<f32>>;
${
  lookup
    ? `
struct MaterialRow { base:vec4<f32>, emission:vec4<f32>, surface:vec4<f32> }
@group(${triangleGroup}) @binding(0) var<storage,read> materialRows:array<MaterialRow>;
@group(${triangleGroup}) @binding(1) var<storage,read> materialIds:array<u32>;`
    : ''
}
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) normal: vec3<f32>, @location(1) world: vec3<f32>,
  @location(2) color: vec4<f32>, @location(3) weight: vec4<f32>,
  ${materials ? '@location(4) base:vec4<f32>, @location(5) emission:vec4<f32>, @location(6) surface:vec4<f32>,' : ''}
}
@vertex fn vs(@location(0) position: vec4<f32>, @location(1) normal: vec3<f32>,
 @location(2) color: vec4<f32>, @location(3) weight: vec4<f32>, @location(4) boneIndex:u32
 ${materials ? materialInput : ''}) -> Vertex {
  let bone = bones[boneIndex];
  let world = bone * position;
  var clip = state.projection * world;
  clip.z = (clip.z + clip.w) * 0.5;
  var result: Vertex;
  result.position=clip; result.world=world.xyz;
  result.normal=mat3x3<f32>(bone[0].xyz,bone[1].xyz,bone[2].xyz)*normal;
  result.color=color; result.weight=weight;
  ${
    lookup
      ? `
  // vertex_index includes firstVertex. Adding one maps the legacy sentinel to row zero.
  let row=materialRows[materialIds[vertexIndex/3u]+1u];
  let base=row.base; let emission=row.emission; let surface=row.surface;`
      : ''
  }
  ${materials ? 'result.base=base; result.emission=emission; result.surface=surface;' : ''}
  return result;
}
fn safeNormal(v:vec3<f32>) -> vec3<f32> {
  let magnitude=length(v); if(magnitude>0.0){return v/magnitude;} return vec3<f32>(0.0);
}
${effectWGSL(effects)}
${NATIVE_TINT_WGSL}
${textured ? TEXTURE_WGSL : ''}
${materials ? STUDIO_WGSL(mode === 'pcss') : ''}
${
  surfaceShader
    ? `
fn cameraForward()->vec3<f32>{
 let dir=vec3<f32>(state.projection[0].w,state.projection[1].w,state.projection[2].w);
 if(length(dir)>0.){return normalize(dir);}
 return vec3<f32>(0.,0.,1.);
}
${surfaceShader}
`
    : ''
}
@fragment fn fs(vertex:Vertex,@builtin(front_facing) front:bool) -> @location(0) vec4<f32> {
 var normal=safeNormal(vertex.normal); if(!front${effects?.mirror ? ' != reflectionPass()' : ''}){normal = -normal;}
 let base=nativeTint(vertex.color.rgb,vertex.weight.zw); var color=base*0.15;
 let viewDir=safeNormal(state.camera.xyz-vertex.world);
 ${
   materials
     ? `let surfaceBase=${textured ? 'sampleBaseColor(vertex.base.xyz,vertex.weight.xy)' : 'vertex.base.xyz'};
   if(vertex.surface.w>.5){
   var eye=viewDir;
   if(dot(eye,eye)==0.){eye=normal;}
   if(dot(eye,normal)<0.){normal=-normal;}
   var shaded=vec4<f32>(${contact}preview(vertex,normal,eye,surfaceBase),clamp(1.0+vertex.color.a,0.0,1.0));
   ${effects?.mirror ? 'if(reflectionPass() && planeDistance(vertex.world)<=.0001){discard;} shaded=reflectSurface(shaded,vertex.world,normal);' : ''}
   return ${surfaceShader ? 'shadeSurface(vertex,shaded,surfaceBase,normal,eye)' : 'shaded'};
 }`
     : ''
 }
 for(var i=0u;i<u32(state.count.x);i++) {
   let lightDir=safeNormal(state.lightPositions[i].xyz-vertex.world);
   let diffuse=max(dot(lightDir,normal),0.0);
   let specular=pow(max(dot(reflect(-lightDir,normal),viewDir),0.0),24.0);
   color+=${mode === 'pcss' ? 'visibility(i,vertex.world,normal)*' : ''}state.lightColors[i].rgb*(base*diffuse+vec3<f32>(specular));
 }
 ${effects?.mirror ? 'if(reflectionPass() && planeDistance(vertex.world)<=.0001){discard;}' : ''}
 let result=vec4<f32>(${contact}color,clamp(1.0+vertex.color.a,0.0,1.0));
 return ${effects?.mirror ? 'reflectSurface(result,vertex.world,normal)' : 'result'};
}`;
}
export const DEFAULT_WEBGPU_SHADER = phongShader(false);
export const MATERIAL_WEBGPU_SHADER = phongShader(true);
export const TEXTURED_STUDIO_SHADER = phongShader(true, true);

export const PRESENT_SHADER = `
@group(0) @binding(0) var image:texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) index:u32)->@builtin(position) vec4<f32>{
 let points=array<vec2<f32>,3>(vec2<f32>(-1.0,-1.0),vec2<f32>(3.0,-1.0),vec2<f32>(-1.0,3.0));
 return vec4<f32>(points[index],0.0,1.0);
}
@fragment fn fs(@builtin(position) position:vec4<f32>)->@location(0) vec4<f32>{
 let color=textureLoad(image,vec2<i32>(position.xy),0);
 return vec4<f32>(color.rgb*color.a,color.a);
}`;
