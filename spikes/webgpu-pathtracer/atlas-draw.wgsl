// One atlas-wide viewport. Every emitted fan is already clipped to its tile frustum.
@group(0) @binding(0) var<storage,read> vertices: array<vec4<f32>>;
@group(0) @binding(1) var<uniform> info: vec4<u32>; // edge, padded pitch, columns, quota
struct Fragment { @builtin(position) position: vec4<f32>, @location(0) @interpolate(flat) tile: u32 }
@vertex fn atlasVertex(@builtin(vertex_index) index: u32) -> Fragment {
  var output: Fragment;
  if (index>=arrayLength(&vertices)) { output.position=vec4<f32>(2,2,2,1); return output; }
  let vertex=vertices[index]; let tile=u32(vertex.w);
  let origin=vec2<f32>(f32(tile%info.z),f32(tile/info.z))*f32(info.y)+1.0;
  let local=vertex.xy/vertex.z;
  let pixel=origin+(local+1.0)*f32(info.x)*0.5;
  let ndc=pixel/f32(info.z*info.y)*2.0-1.0;
  output.position=vec4<f32>(ndc.x,-ndc.y,0,1); output.tile=tile; return output;
}
@fragment fn atlasFragment(input: Fragment) -> @location(0) vec4<f32> {
  let origin=vec2<u32>(input.tile%info.z,input.tile/info.z)*info.y+1u;
  let pixel=vec2<u32>(input.position.xy);
  if (any(pixel<origin) || any(pixel>=origin+info.x)) { discard; }
  let q=vec2<i32>((pixel-origin)*2u+1u)-i32(info.x);
  if (q.x*q.x+q.y*q.y>i32(info.x*info.x)) { discard; }
  return vec4<f32>(1);
}
