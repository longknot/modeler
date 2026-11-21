// Atlas reduction owns its frame independently of circular team scheduling.
var<workgroup> atlasFrame: RasterFrame;
// GPU candidate streaming -> clipped fans -> hardware draw -> mask reduction.
override ATLAS_COMPACT: u32 = 1u;
const ATLAS_QUOTA: u32 = 64u;
struct AtlasCursor { node: u32, first: u32, count: u32, brute: u32, state: u32, prepared: u32, emitted: u32, initialized: u32 }
struct AtlasState {
  vertices: atomic<u32>, instances: u32, firstVertex: u32, firstInstance: u32,
  unfinished: atomic<u32>, candidates: atomic<u32>, overflow: atomic<u32>, scheduled: u32,
  dispatch: array<u32,16>, activeTiles: array<u32,ATLAS_HITS*2u>,
  framePadding: array<u32,ATLAS_PADDING>,
  cursors: array<AtlasCursor,ATLAS_HITS>, frames: array<RasterFrame,ATLAS_HITS>, pairs: array<u32>,
}
@group(2) @binding(0) var<storage, read_write> atlasState: AtlasState;
@group(2) @binding(2) var atlasTexture: texture_2d<f32>;
@group(2) @binding(3) var<uniform> atlasInfo: vec4<u32>; // edge, pitch, columns, candidate quota
// dispatch[0..8]: indirect generate/emit/reduce triples; 9=count, 10=iteration, 11=list.
@compute @workgroup_size(1)
fn atlasBegin() {
  if (atlasState.dispatch[10]==0u) { atlasState.dispatch[9]=mapRange.y; }
  let count=atlasState.dispatch[9];
  atlasState.scheduled=count;
  atlasState.dispatch[0]=(count+63u)/64u;
  atlasState.dispatch[1]=1u; atlasState.dispatch[2]=1u;
  atlasState.dispatch[3]=(count*atlasInfo.w+63u)/64u;
  atlasState.dispatch[4]=1u; atlasState.dispatch[5]=1u;
  atlasState.dispatch[6]=count;
  atlasState.dispatch[7]=1u; atlasState.dispatch[8]=1u;
}
@compute @workgroup_size(1)
fn atlasEnd() {
  atlasState.dispatch[9]=atomicLoad(&atlasState.unfinished);
  atlasState.dispatch[10]++;
  atlasState.dispatch[11]=1u-atlasState.dispatch[11];
}
fn atlasCount() -> u32 { return select(mapRange.y,atlasState.dispatch[9],ATLAS_COMPACT!=0u); }
fn atlasSlot(index: u32) -> u32 {
  if (ATLAS_COMPACT==0u || atlasState.dispatch[10]==0u) { return index; }
  return atlasState.activeTiles[atlasState.dispatch[11]*ATLAS_HITS+index];
}
@compute @workgroup_size(64)
fn atlasCandidates(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=atlasCount()) { return; }
  let slot=atlasSlot(id.x);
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
var<workgroup> atlasActive: u32;
@compute @workgroup_size(64)
fn atlasReduce(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  // Both dispatch paths launch exactly the live group count; avoid a storage-
  // dependent early return before workgroup barriers (WGSL uniformity).
  let slot=atlasSlot(group.x); let pixel=mapRange.x+slot;
  if (lane==0u) { atlasActive=u32(atlasState.cursors[slot].state!=2u); atlasFrame=atlasState.frames[slot]; }
  if (workgroupUniformLoad(&atlasActive)==0u) { return; }
  if (workgroupUniformLoad(&atlasFrame.valid)==0u) {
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
      storeRaster(pixel,atlasFrame,bits,atlasState.cursors[slot].prepared);
      atlasState.cursors[slot].state=2u;
    } else {
      let next=atomicAdd(&atlasState.unfinished,1u);
      if (ATLAS_COMPACT!=0u) { atlasState.activeTiles[(1u-atlasState.dispatch[11])*ATLAS_HITS+next]=slot; }
    }
  }
}
