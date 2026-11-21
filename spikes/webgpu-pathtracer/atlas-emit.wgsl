// Compute clipping reference: unchanged polygon/fan arithmetic.
@group(2) @binding(1) var<storage, read_write> atlasVertices: array<vec4<f32>>;
struct AtlasPolygon { points: array<vec3<f32>,12>, count: u32 }
fn clipAtlasSide(input: AtlasPolygon, plane: vec3<f32>) -> AtlasPolygon {
  var output: AtlasPolygon;
  if (input.count==0u) { return output; }
  var previous=input.points[input.count-1u]; var dp=dot(previous,plane);
  for(var i=0u;i<input.count;i++) {
    let point=input.points[i]; let d=dot(point,plane);
    if ((d>=0.0)!=(dp>=0.0)) { output.points[output.count]=mix(previous,point,dp/(dp-d)); output.count++; }
    if (d>=0.0) { output.points[output.count]=point; output.count++; }
    previous=point; dp=d;
  }
  return output;
}
@compute @workgroup_size(64)
fn atlasEmit(@builtin(global_invocation_id) id: vec3<u32>) {
  let indexInList=id.x/atlasInfo.w; let item=id.x%atlasInfo.w;
  if (indexInList>=atlasCount()) { return; }
  let slot=atlasSlot(indexInList);
  if (item>=atlasState.cursors[slot].emitted) { return; }
  let frame=atlasState.frames[slot];
  // Keep the reference setup in place and avoid array-return intermediates.
  // Frame construction, slab clipping and lighting remain shared with raster maps.
  let index=atlasState.pairs[slot*ATLAS_QUOTA+item];
  let triangle=triangles[index];
  var polygon: RasterPolygon; polygon.count=3u;
  let a=triangle.a.position.xyz-frame.origin;
  let b=triangle.b.position.xyz-frame.origin;
  let c=triangle.c.position.xyz-frame.origin;
  polygon.points[0]=vec3<f32>(dot(a,frame.tangent),dot(a,frame.bitangent),dot(a,frame.axis));
  polygon.points[1]=vec3<f32>(dot(b,frame.tangent),dot(b,frame.bitangent),dot(b,frame.axis));
  polygon.points[2]=vec3<f32>(dot(c,frame.tangent),dot(c,frame.bitangent),dot(c,frame.axis));
  let z=vec3<f32>(polygon.points[0].z,polygon.points[1].z,polygon.points[2].z);
  let nearest=min(min(z.x,z.y),z.z); let farthest=max(max(z.x,z.y),z.z);
  if (farthest<EPSILON || nearest>frame.far) { return; }
  if (nearest<EPSILON) { polygon=clipRasterPolygon(polygon,EPSILON,true); }
  if (farthest>frame.far) { polygon=clipRasterPolygon(polygon,frame.far,false); }

  var clipped: AtlasPolygon; clipped.count=polygon.count;
  for(var i=0u;i<polygon.count;i++) { clipped.points[i]=polygon.points[i]; }
  clipped=clipAtlasSide(clipped,vec3<f32>(1,0,frame.scale));
  clipped=clipAtlasSide(clipped,vec3<f32>(-1,0,frame.scale));
  clipped=clipAtlasSide(clipped,vec3<f32>(0,1,frame.scale));
  clipped=clipAtlasSide(clipped,vec3<f32>(0,-1,frame.scale));
  if (clipped.count<3u) { return; }
  if (clipped.count>9u) { atomicStore(&atlasState.overflow,1u); return; }
  let count=(clipped.count-2u)*3u;
  let base=atomicAdd(&atlasState.vertices,count);
  if (base+count>arrayLength(&atlasVertices)) { atomicStore(&atlasState.overflow,1u); return; }
  for(var i=0u;i<clipped.count-2u;i++) {
    let a=clipped.points[0]; let b=clipped.points[i+1u]; let c=clipped.points[i+2u];
    atlasVertices[base+i*3u]=vec4<f32>(a.xy/frame.scale,a.z,f32(slot));
    atlasVertices[base+i*3u+1u]=vec4<f32>(b.xy/frame.scale,b.z,f32(slot));
    atlasVertices[base+i*3u+2u]=vec4<f32>(c.xy/frame.scale,c.z,f32(slot));
  }
}
