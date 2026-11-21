// Appended to the shared trace/map/raster source: original geometry/frame ABI.
@group(2) @binding(0) var<storage,read> clipPairs: array<vec2<u32>>;
@group(2) @binding(1) var<storage,read> clipFrames: array<RasterFrame>;
@group(2) @binding(2) var<uniform> info: vec4<u32>;
struct ClippedVertex {
  @builtin(position) position: vec4<f32>,
  @location(0) @interpolate(flat) tile: u32,
  @builtin(clip_distances) distances: array<f32,6>,
}
@vertex fn atlasVertex(@builtin(vertex_index) index: u32) -> ClippedVertex {
  var output: ClippedVertex;
  if (index/3u>=arrayLength(&clipPairs)) {
    output.position=vec4<f32>(2,2,2,1);
    output.distances=array<f32,6>(-1,-1,-1,-1,-1,-1);
    return output;
  }
  let pair=clipPairs[index/3u]; let tile=pair.y; let frame=clipFrames[tile];
  var vertex: vec3<f32>;
  switch (index%3u) {
    case 0u: { vertex=triangles[pair.x].a.position.xyz; }
    case 1u: { vertex=triangles[pair.x].b.position.xyz; }
    default: { vertex=triangles[pair.x].c.position.xyz; }
  }
  let delta=vertex-frame.origin;
  let p=vec3<f32>(dot(delta,frame.tangent)/frame.scale,dot(delta,frame.bitangent)/frame.scale,dot(delta,frame.axis));
  let origin=vec2<f32>(f32(tile%info.z),f32(tile/info.z))*f32(info.y)+1.0;
  let extent=f32(info.z*info.y);
  let center=(origin+f32(info.x)*0.5)/extent*2.0-1.0;
  let xy=center*p.z+p.xy*(f32(info.x)/extent);
  output.position=vec4<f32>(xy.x,-xy.y,p.z-EPSILON,p.z);
  output.tile=tile;
  output.distances=array<f32,6>(p.z-EPSILON,frame.far-p.z,p.x+p.z,p.z-p.x,p.y+p.z,p.z-p.y);
  return output;
}
