@group(1) @binding(0) var<storage,read_write> denoisePixels:array<DenoisePixel>;
fn denoiseRecord(pixel:u32, indirect:vec3<f32>, surface:Surface, valid:bool, denoiseTriangle:u32) {
  let first=state.size.w==0u && (!DEFER_PRIMARY || cameraIndex()==0u);
  var previous=denoisePixels[pixel];
  if(first) {
    previous=DenoisePixel(vec4<f32>(0,0,0,f32(valid)),vec4<f32>(surface.position,0),
      vec4<f32>(surface.normal,0),vec4<f32>(surface.albedo,0));
    // Read the real primary triangle without a second traversal: supplied by instrumentation.
    previous.position.w=f32(denoiseTriangle+1u);
  }
  let compatible=valid && previous.position.w==f32(denoiseTriangle+1u) &&
    dot(previous.normal.xyz,surface.normal)>=0.95 &&
    all(abs(previous.albedo.xyz-surface.albedo)<=vec3<f32>(0.01));
  previous.indirect.w*=f32(compatible);
  if(valid) { previous.indirect=vec4<f32>(previous.indirect.xyz+indirect*select(1.0,cameraWeight(),DEFER_PRIMARY),previous.indirect.w); }
  denoisePixels[pixel]=previous;
}
