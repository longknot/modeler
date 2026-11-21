@group(0) @binding(0) var<storage,read> rawSums:array<vec4<f32>>;
@group(0) @binding(1) var<storage,read> guides:array<DenoisePixel>;
@group(0) @binding(2) var<storage,read_write> filtered:array<vec4<f32>>;
@group(0) @binding(3) var<uniform> dimensions:vec4<u32>;
fn irradiance(index:u32) -> vec3<f32> {
  let albedo=guides[index].albedo.xyz;
  return select(vec3<f32>(0),guides[index].indirect.xyz/max(rawSums[index].w,1.0)/max(albedo,vec3<f32>(0.0001)),albedo>vec3<f32>(0.0001));
}
@compute @workgroup_size(8,8)
fn filterDiffuse(@builtin(global_invocation_id) id:vec3<u32>) {
  if(any(id.xy>=dimensions.xy)) { return; }
  let index=id.y*dimensions.x+id.x;
  let raw=rawSums[index]; let mean=raw.rgb/max(raw.w,1.0);
  let center=guides[index];
  if(center.indirect.w==0.0) { filtered[index]=vec4<f32>(mean,1); return; }
  let kernel=array<f32,5>(1,4,6,4,1);
  var sum=vec3<f32>(0); var total=0.0;
  for(var y=-2;y<=2;y++) { for(var x=-2;x<=2;x++) {
    let pixel=vec2<i32>(id.xy)+vec2<i32>(x,y);
    if(any(pixel<vec2<i32>(0)) || any(pixel>=vec2<i32>(dimensions.xy))) { continue; }
    let neighbor=u32(pixel.y)*dimensions.x+u32(pixel.x); let guide=guides[neighbor];
    if(guide.indirect.w==0.0) { continue; }
    let normal=clamp(dot(center.normal.xyz,guide.normal.xyz),0.0,1.0);
    let delta=guide.position.xyz-center.position.xyz;
    if(normal<0.9 || abs(dot(delta,center.normal.xyz))>max(0.0001,0.1*length(delta))) { continue; }
    let weight=kernel[u32(x+2)]*kernel[u32(y+2)]*pow(normal,32.0);
    sum+=irradiance(neighbor)*weight; total+=weight;
  } }
  let indirect=center.indirect.xyz/max(raw.w,1.0);
  let replacement=select(irradiance(index),sum/max(total,1e-20),total>0.0)*center.albedo.xyz;
  filtered[index]=vec4<f32>(max(mean-indirect+replacement,vec3<f32>(0)),1);
}
