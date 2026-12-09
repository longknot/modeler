// Display conversion runs only when refreshing the preview, directly from linear sums.
@group(0) @binding(0) var<storage, read> accumulation: array<vec4<f32>>;
@group(0) @binding(1) var<uniform> dimensions: vec4<u32>;

@vertex fn vs(@builtin(vertex_index) index: u32) -> @builtin(position) vec4<f32> {
  let points = array<vec2<f32>,3>(vec2<f32>(-1,-1),vec2<f32>(3,-1),vec2<f32>(-1,3));
  return vec4<f32>(points[index],0,1);
}
fn displaySrgb(mapped: vec3<f32>) -> vec3<f32> {
  return select(1.055*pow(mapped,vec3<f32>(1.0/2.4))-0.055,12.92*mapped,mapped<=vec3<f32>(0.0031308));
}
fn display(linear: vec3<f32>) -> vec3<f32> {
  return displaySrgb(vec3<f32>(1)-exp(-max(linear,vec3<f32>(0))));
}
@fragment fn fs(@builtin(position) position: vec4<f32>) -> @location(0) vec4<f32> {
  let pixel = vec2<u32>(position.xy);
  let sum = accumulation[pixel.y*dimensions.x+pixel.x];
  let average=sum.rgb/max(sum.a,1.0);
  if(dimensions.z==1u) { return vec4<f32>(displaySrgb(clamp(average,vec3<f32>(0),vec3<f32>(1))),1); }
  return vec4<f32>(display(average),1);
}
