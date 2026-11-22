struct ProbeFace { origin:vec4<f32>, right:vec4<f32>, up:vec4<f32>, forward:vec4<f32>, range:vec4<f32> }
@group(1) @binding(0) var<storage,read> probeProxyVertices:array<vec4<f32>>;
@group(1) @binding(1) var<storage,read> probeRenderIndices:array<u32>;
@group(1) @binding(2) var<uniform> probeFace:ProbeFace;
struct ProbeVertex {
  @builtin(position) clip:vec4<f32>, @location(0) world:vec3<f32>,
  @location(1) bary:vec2<f32>, @location(2) @interpolate(flat) triangle:u32,
}
@vertex fn probeVertex(@builtin(vertex_index) vertex:u32)->ProbeVertex {
  let id=probeRenderIndices[vertex/3u];let corner=vertex%3u;
  var world:vec3<f32>;var original=id;
  if(id<state.size.z){
    let tri=triangles[id];
    if(corner==0u){world=tri.a.position.xyz;}else if(corner==1u){world=tri.b.position.xyz;}else{world=tri.c.position.xyz;}
  }else{
    let at=(id-state.size.z)*3u;
    world=probeProxyVertices[at+corner].xyz;original=u32(probeProxyVertices[at].w);
  }
  let delta=world-probeFace.origin.xyz;let z=dot(delta,probeFace.forward.xyz);
  let near=probeFace.range.x;let far=probeFace.range.y;
  let bary=select(select(vec2<f32>(0),vec2<f32>(1,0),corner==1u),vec2<f32>(0,1),corner==2u);
  return ProbeVertex(vec4<f32>(dot(delta,probeFace.right.xyz),dot(delta,probeFace.up.xyz),far/(far-near)*z-far*near/(far-near),z),world,bary,original);
}
@fragment fn probeFragment(input:ProbeVertex)->@location(0) vec4<f32> {
  let delta=input.world-probeFace.origin.xyz;let distance=length(delta);
  let surface=surfaceAt(Hit(distance,input.triangle,input.bary),probeFace.origin.xyz,delta/max(distance,1e-20));
  if(surface.material==1u){return vec4<f32>(0,0,0,1);}
  var color=vec3<f32>(0);
  let pixel=u32(input.clip.x)+16u*u32(input.clip.y)+u32(probeFace.range.z)*256u+u32(probeFace.range.w)*65536u;
  for(var s=0u;s<4u;s++){color+=directLighting(surface,pixel,s,0u,vec3<f32>(1));}
  return vec4<f32>(color*0.25,1);
}
