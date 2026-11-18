/** Fixed SPEC-0140 binding ABI; canonical OpenGL clip depth converts in vs. */
export const DEFAULT_WEBGPU_SHADER = `
struct State {
  projection: mat4x4<f32>, bones: array<mat4x4<f32>,32>, camera: vec4<f32>,
  lightPositions: array<vec4<f32>,4>, lightColors: array<vec4<f32>,4>, count: vec4<f32>,
}
@group(0) @binding(0) var<uniform> state: State;
struct Vertex {
  @builtin(position) position: vec4<f32>,
  @location(0) normal: vec3<f32>, @location(1) world: vec3<f32>,
  @location(2) color: vec4<f32>, @location(3) weight: vec4<f32>,
}
@vertex fn vs(@location(0) position: vec4<f32>, @location(1) normal: vec3<f32>,
 @location(2) color: vec4<f32>, @location(3) weight: vec4<f32>, @location(4) boneIndex:u32) -> Vertex {
  let bone = state.bones[boneIndex];
  let world = bone * position;
  var clip = state.projection * world;
  clip.z = (clip.z + clip.w) * 0.5;
  var result: Vertex;
  result.position=clip; result.world=world.xyz;
  result.normal=mat3x3<f32>(bone[0].xyz,bone[1].xyz,bone[2].xyz)*normal;
  result.color=color; result.weight=weight; return result;
}
fn safeNormal(v:vec3<f32>) -> vec3<f32> {
  let magnitude=length(v); if(magnitude>0.0){return v/magnitude;} return vec3<f32>(0.0);
}
@fragment fn fs(vertex:Vertex,@builtin(front_facing) front:bool) -> @location(0) vec4<f32> {
 var normal=safeNormal(vertex.normal); if(!front){normal = -normal;}
 let p=abs(fract(vec3<f32>(fract(vertex.weight.x))+vec3<f32>(0.0,2.0/3.0,1.0/3.0))*6.0-3.0);
 let hue=mix(vec3<f32>(1.0),clamp(p-1.0,vec3<f32>(0.0),vec3<f32>(1.0)),vec3<f32>(0.65));
 let base=vertex.color.rgb*hue; var color=base*0.15;
 let viewDir=safeNormal(state.camera.xyz-vertex.world);
 for(var i=0u;i<u32(state.count.x);i++) {
   let lightDir=safeNormal(state.lightPositions[i].xyz-vertex.world);
   let diffuse=max(dot(lightDir,normal),0.0);
   let specular=pow(max(dot(reflect(-lightDir,normal),viewDir),0.0),24.0);
   color+=state.lightColors[i].rgb*(base*diffuse+vec3<f32>(specular));
 }
 return vec4<f32>(color,clamp(1.0+vertex.color.a,0.0,1.0));
}`;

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
