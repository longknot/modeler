struct Fragment { @builtin(position) position: vec4<f32>, @location(0) @interpolate(flat) tile: u32 }
@fragment fn atlasFragment(input: Fragment) -> @location(0) vec4<f32> {
  let origin=vec2<u32>(input.tile%info.z,input.tile/info.z)*info.y+1u;
  let pixel=vec2<u32>(input.position.xy);
  if (any(pixel<origin) || any(pixel>=origin+info.x)) { discard; }
  let q=vec2<i32>((pixel-origin)*2u+1u)-i32(info.x);
  if (q.x*q.x+q.y*q.y>i32(info.x*info.x)) { discard; }
  return vec4<f32>(1);
}
