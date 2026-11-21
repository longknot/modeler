// GPU candidate streaming -> clipped fans -> hardware draw -> mask reduction.
const ATLAS_QUOTA: u32 = 64u;
struct AtlasCursor { node: u32, first: u32, count: u32, brute: u32, state: u32, prepared: u32, emitted: u32, initialized: u32 }
struct AtlasState {
  vertices: atomic<u32>, instances: u32, firstVertex: u32, firstInstance: u32,
  unfinished: atomic<u32>, candidates: atomic<u32>, overflow: atomic<u32>, pad: u32,
  cursors: array<AtlasCursor,ATLAS_HITS>, frames: array<RasterFrame,ATLAS_HITS>, pairs: array<u32>,
}
@group(2) @binding(0) var<storage, read_write> atlasState: AtlasState;
@group(2) @binding(1) var<storage, read_write> atlasVertices: array<vec4<f32>>;
@group(2) @binding(2) var atlasTexture: texture_2d<f32>;
@group(2) @binding(3) var<uniform> atlasInfo: vec4<u32>; // edge, pitch, columns, candidate quota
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
fn atlasCandidates(@builtin(global_invocation_id) id: vec3<u32>) {
  let slot=id.x;
  if (slot>=mapRange.y) { return; }
  var cursor=atlasState.cursors[slot]; cursor.emitted=0u;
  if (cursor.state==2u) { atlasState.cursors[slot]=cursor; return; }
  if (cursor.initialized==0u) {
    atlasState.frames[slot]=makeRasterFrame(mapRange.x+slot); cursor.initialized=1u;
  }
  let frame=atlasState.frames[slot];
  if (frame.valid==0u) { cursor.state=1u; atlasState.cursors[slot]=cursor; return; }
  nextNode=cursor.node; nextFirst=cursor.first; nextCount=cursor.count; nextBrute=cursor.brute;
  for(var i=0u;i<atlasInfo.w;i++) {
    let index=nextCandidate(frame.origin,frame.axis,frame.distance);
    if (index==0xffffffffu) { cursor.state=1u; break; }
    atlasState.pairs[slot*ATLAS_QUOTA+i]=index; cursor.emitted++;
  }
  cursor.node=nextNode; cursor.first=nextFirst; cursor.count=nextCount; cursor.brute=nextBrute;
  cursor.prepared+=cursor.emitted;
  atomicAdd(&atlasState.candidates,cursor.emitted);
  atlasState.cursors[slot]=cursor;
}
@compute @workgroup_size(64)
fn atlasEmit(@builtin(global_invocation_id) id: vec3<u32>) {
  let slot=id.x/atlasInfo.w; let item=id.x%atlasInfo.w;
  if (slot>=mapRange.y || item>=atlasState.cursors[slot].emitted) { return; }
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
var<workgroup> atlasActive: u32;
@compute @workgroup_size(64)
fn atlasReduce(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  let slot=group.x; let pixel=mapRange.x+slot;
  if (slot>=mapRange.y) { return; }
  if (lane==0u) { atlasActive=u32(atlasState.cursors[slot].state!=2u); rasterFrame=atlasState.frames[slot]; }
  if (workgroupUniformLoad(&atlasActive)==0u) { return; }
  if (workgroupUniformLoad(&rasterFrame.valid)==0u) {
    if (lane==0u) { mapResults[pixel]=MapResult(vec4<f32>(0),vec4<u32>(0)); atlasState.cursors[slot].state=2u; } return;
  }
  var blocked=0u;
  if (lane<RASTER_EDGE*RASTER_EDGE && rasterActive(lane)) {
    let origin=vec2<u32>(slot%atlasInfo.z,slot/atlasInfo.z)*atlasInfo.y+1u;
    let texel=origin+vec2<u32>(lane%RASTER_EDGE,lane/RASTER_EDGE);
    blocked=u32(textureLoad(atlasTexture,vec2<i32>(texel),0).x>0.5);
  }
  covered[lane]=blocked; workgroupBarrier();
  if (lane==0u) {
    var bits=vec2<u32>(0);
    for(var i=0u;i<RASTER_EDGE*RASTER_EDGE;i++) { bits[i/32u] |= covered[i]<<(i%32u); }
    if (atlasState.cursors[slot].state==1u || all(bits==diskMask())) {
      storeRaster(pixel,rasterFrame,bits,atlasState.cursors[slot].prepared);
      atlasState.cursors[slot].state=2u;
    } else { atomicAdd(&atlasState.unfinished,1u); }
  }
}
