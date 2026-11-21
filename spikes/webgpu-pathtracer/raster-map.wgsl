// Approximate Cartesian disk coverage. No per-cell 3D intersection tests.
override RASTER_EDGE: u32 = 8u;
override DISK_LOW: u32 = 0u;
override DISK_HIGH: u32 = 0u;
override DISK_CELLS: u32 = 52u;
struct RasterFrame {
  origin: vec3<f32>, axis: vec3<f32>, tangent: vec3<f32>, bitangent: vec3<f32>,
  distance: f32, scale: f32, far: f32, valid: u32,
}
struct RasterPolygon { points: array<vec3<f32>,6>, count: u32 }
fn diskMask() -> vec2<u32> { return vec2<u32>(DISK_LOW,DISK_HIGH); }
fn rasterActive(cell: u32) -> bool { return (diskMask()[cell/32u] & (1u<<(cell%32u)))!=0u; }
fn makeRasterFrame(pixel: u32) -> RasterFrame {
  var frame: RasterFrame;
  let hit=primaryHits[pixel];
  if (hit.position.w==0.0 || hit.albedo.w!=0.0 || state.lightPosition.w<=0.0) { return frame; }
  if (length(state.lightPosition.xyz-hit.position.xyz)<=state.lightPosition.w+EPSILON) { return frame; }
  frame.origin=mapOrigin(hit);
  let delta=state.lightPosition.xyz-frame.origin;
  frame.distance=length(delta);
  if (frame.distance<=state.lightPosition.w+EPSILON) { return frame; }
  frame.axis=delta/frame.distance;
  frame.far=frame.distance-state.lightPosition.w;
  frame.scale=state.lightPosition.w/sqrt(frame.distance*frame.distance-state.lightPosition.w*state.lightPosition.w);
  let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(frame.axis.y)>0.9);
  let t=normalize(cross(helper,frame.axis)); let b=cross(frame.axis,t);
  let angle=random(pixel,state.size.w,0u,8u)*2.0*PI;
  frame.tangent=t*cos(angle)+b*sin(angle);
  frame.bitangent=b*cos(angle)-t*sin(angle);
  frame.valid=1u;
  return frame;
}
fn clipRasterPolygon(polygon: RasterPolygon, z: f32, keepNear: bool) -> RasterPolygon {
  var result: RasterPolygon;
  if (polygon.count==0u) { return result; }
  var previous=polygon.points[polygon.count-1u];
  var previousInside=select(previous.z<=z,previous.z>=z,keepNear);
  for (var i=0u;i<polygon.count;i++) {
    let current=polygon.points[i];
    let inside=select(current.z<=z,current.z>=z,keepNear);
    if (inside!=previousInside) {
      result.points[result.count]=mix(previous,current,(z-previous.z)/(current.z-previous.z));
      result.count++;
    }
    if (inside) { result.points[result.count]=current; result.count++; }
    previous=current; previousInside=inside;
  }
  return result;
}
fn rasterTriangle(index: u32, frame: RasterFrame) -> vec2<u32> {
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
  if (farthest<EPSILON || nearest>frame.far) { return vec2<u32>(0); }
  if (nearest<EPSILON) { polygon=clipRasterPolygon(polygon,EPSILON,true); }
  if (farthest>frame.far) { polygon=clipRasterPolygon(polygon,frame.far,false); }
  if (polygon.count<3u) { return vec2<u32>(0); }
  var points: array<vec2<f32>,6>;
  var lower=vec2<f32>(1e30); var upper=vec2<f32>(-1e30);
  var area=0.0;
  for (var i=0u;i<polygon.count;i++) {
    points[i]=polygon.points[i].xy/(polygon.points[i].z*frame.scale);
    lower=min(lower,points[i]); upper=max(upper,points[i]);
  }
  for (var i=0u;i<polygon.count;i++) {
    let a=points[i]; let b=points[(i+1u)%polygon.count]; area+=a.x*b.y-a.y*b.x;
  }
  if (abs(area)<1e-10 || any(lower>vec2<f32>(1)) || any(upper<vec2<f32>(-1))) { return vec2<u32>(0); }
  // Inclusive center coverage, with 1e-5 tolerance in raster coordinates.
  let tolerance=1e-5;
  let edge=f32(RASTER_EDGE);
  let first=max(0,i32(ceil((max(lower.y,-1.0)+1.0)*edge*0.5-0.5-tolerance)));
  let last=min(i32(RASTER_EDGE)-1,i32(floor((min(upper.y,1.0)+1.0)*edge*0.5-0.5+tolerance)));
  var mask=vec2<u32>(0);
  for (var row=first;row<=last;row++) {
    let y=(2.0*f32(row)+1.0)/edge-1.0;
    var left=1e30; var right=-1e30;
    for (var i=0u;i<polygon.count;i++) {
      let a=points[i]; let b=points[(i+1u)%polygon.count];
      if (y<min(a.y,b.y)-tolerance || y>max(a.y,b.y)+tolerance) { continue; }
      if (abs(a.y-b.y)<1e-12) { left=min(left,min(a.x,b.x)); right=max(right,max(a.x,b.x)); }
      else {
        let x=a.x+(y-a.y)*(b.x-a.x)/(b.y-a.y);
        left=min(left,x); right=max(right,x);
      }
    }
    if (right<left || left>1.0 || right< -1.0) { continue; }
    let start=max(0,i32(ceil((max(left,-1.0)+1.0)*edge*0.5-0.5-tolerance)));
    let end=min(i32(RASTER_EDGE)-1,i32(floor((min(right,1.0)+1.0)*edge*0.5-0.5+tolerance)));
    if (start>end) { continue; }
    let span=((1u<<u32(end-start+1))-1u)<<u32(start);
    let shift=u32(row)*RASTER_EDGE;
    if (shift<32u) {
      mask.x |= span<<shift;
      if (shift>0u) { mask.y |= span>>(32u-shift); }
    } else { mask.y |= span<<(shift-32u); }
  }
  return mask & diskMask();
}
fn rasterRadiance(hit: PrimaryHit, frame: RasterFrame, mask: vec2<u32>) -> vec3<f32> {
  let blocked=countOneBits(mask.x)+countOneBits(mask.y);
  let visibility=f32(DISK_CELLS-blocked)/f32(DISK_CELLS);
  return hit.albedo.xyz/PI*state.lightColor.xyz/(frame.distance*frame.distance)*max(dot(hit.normal.xyz,frame.axis),0.0)*visibility;
}
fn storeRaster(pixel: u32, frame: RasterFrame, mask: vec2<u32>, candidates: u32) {
  var mean=rasterRadiance(primaryHits[pixel],frame,mask);
  if (state.size.w>0u) { mean=mapResults[pixel].radiance.xyz+(mean-mapResults[pixel].radiance.xyz)/f32(state.size.w+1u); }
  mapResults[pixel]=MapResult(vec4<f32>(mean,0),vec4<u32>(mask,1u,candidates));
}
@compute @workgroup_size(64)
fn rasterHits(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=mapRange.y) { return; }
  let pixel=mapRange.x+id.x;
  let frame=makeRasterFrame(pixel);
  if (frame.valid==0u) { mapResults[pixel]=MapResult(vec4<f32>(0),vec4<u32>(0)); return; }
  var mask=vec2<u32>(0); var candidates=0u;
  loop {
    if (all(mask==diskMask())) { break; }
    let index=nextCandidate(frame.origin,frame.axis,frame.distance);
    if (index==0xffffffffu) { break; }
    mask |= rasterTriangle(index,frame); candidates++;
  }
  storeRaster(pixel,frame,mask,candidates);
}
// Single-hit teams and 2x2 packets share projection, union and early-exit logic.
override RASTER_PACKET: u32 = 1u;
override RASTER_TEAM: u32 = 8u;
const PACKET_CAPACITY: u32 = 64u;
var<workgroup> rasterFrames: array<RasterFrame,4>;
var<workgroup> rasterMasks: array<vec2<u32>,4*RASTER_TEAM>;
var<workgroup> rasterIndices: array<u32,4*RASTER_TEAM>;
var<workgroup> rasterCounts: array<u32,4>;
var<workgroup> rasterLive: u32;
var<workgroup> packetRoots: array<vec2<u32>,64>;
var<workgroup> packetCount: u32;
var<workgroup> packetMode: u32;
var<private> packetCursor: u32;
var<private> packetEnd: u32;
var<private> packetRoot: u32;
fn packetPixel(packet: u32, team: u32) -> u32 {
  let columns=(state.size.x+1u)/2u;
  let xy=vec2<u32>((packet%columns)*2u+team%2u,(packet/columns)*2u+team/2u);
  if (any(xy>=state.size.xy)) { return 0xffffffffu; }
  return xy.y*state.size.x+xy.x;
}
fn buildPacket(packet: u32) {
  packetCount=0u; packetMode=2u;
  var members=0u; var count=0u; var mean=vec3<f32>(0);
  var first=0xffffffffu; var same=true;
  for(var i=0u;i<4u;i++) {
    if (rasterFrames[i].valid==0u) { continue; }
    members |= 1u<<i; count++; mean+=rasterFrames[i].origin;
    let triangle=primaryHits[packetPixel(packet,i)].triangle;
    if (first==0xffffffffu) { first=triangle; } else { same=same && first==triangle; }
  }
  if (count<2u) { return; }
  if ((state.options.w & 1u)==0u) { packetMode=5u; return; }
  mean/=f32(count);
  var spread=0.0;
  for(var i=0u;i<4u;i++) {
    if (rasterFrames[i].valid!=0u) { spread=max(spread,length(rasterFrames[i].origin-mean)); }
  }
  packetMode=3u;
  if (spread>state.lightPosition.w*select(0.5,1.0,same)) { return; }
  // DFS creates an ordered, disjoint cutset. Never truncate on overflow.
  var stack: array<vec3<u32>,10>;
  stack[0]=vec3<u32>(0u,0u,members); var pending=1u;
  loop {
    if (pending==0u) { break; }
    pending--; let item=stack[pending]; let node=nodes[item.x];
    var membership=0u;
    for(var i=0u;i<4u;i++) {
      let frame=rasterFrames[i];
      if ((item.z & (1u<<i))!=0u && coneBounds(node,frame.origin,frame.axis,frame.distance)) { membership |= 1u<<i; }
    }
    if (membership==0u) { continue; }
    if (item.y>=8u || (node.leaf & 7u)!=0u) {
      if (packetCount==PACKET_CAPACITY) { packetCount=0u; packetMode=4u; return; }
      packetRoots[packetCount]=vec2<u32>(item.x,membership); packetCount++;
    } else {
      let left=item.x+1u; let right=nodes[left].escape;
      stack[pending]=vec3<u32>(right,item.y+1u,membership);
      stack[pending+1u]=vec3<u32>(left,item.y+1u,membership); pending+=2u;
    }
  }
  packetMode=1u;
}
fn rasterNext(frame: RasterFrame, team: u32) -> u32 {
  if (RASTER_PACKET==1u || packetMode!=1u) { return nextCandidate(frame.origin,frame.axis,frame.distance); }
  loop {
    if (nextCount>0u) { let result=triangleIndices[nextFirst]; nextFirst++; nextCount--; return result; }
    if (nextNode>=packetEnd) {
      loop {
        if (packetCursor>=packetCount) { return 0xffffffffu; }
        let root=packetRoots[packetCursor]; packetCursor++;
        if ((root.y & (1u<<team))==0u) { continue; }
        nextNode=root.x; packetRoot=root.x; packetEnd=nodes[root.x].escape; break;
      }
    }
    let node=nodes[nextNode];
    if (nextNode!=packetRoot && !coneBounds(node,frame.origin,frame.axis,frame.distance)) { nextNode=node.escape; continue; }
    nextCount=node.leaf & 7u;
    if (nextCount==0u) { nextNode++; } else { nextFirst=node.leaf >> 3u; nextNode=node.escape; }
  }
  return 0xffffffffu;
}
@compute @workgroup_size(RASTER_TEAM*RASTER_PACKET)
fn rasterTeams(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  if (group.x>=mapRange.y) { return; }
  let team=lane/RASTER_TEAM; let thread=lane%RASTER_TEAM;
  var pixel=mapRange.x+group.x;
  if (RASTER_PACKET==4u) { pixel=packetPixel(pixel,team); }
  if (thread==0u && pixel!=0xffffffffu) { rasterFrames[team]=makeRasterFrame(pixel); }
  workgroupBarrier();
  if (RASTER_PACKET==4u && lane==0u) { buildPacket(mapRange.x+group.x); }
  workgroupBarrier();
  let frame=rasterFrames[team];
  var mask=vec2<u32>(0); var candidates=0u;
  loop {
    if (thread==0u) {
      rasterCounts[team]=0u;
      if (frame.valid!=0u && !all(mask==diskMask())) {
        for(var i=0u;i<RASTER_TEAM;i++) {
          let index=rasterNext(frame,team);
          if (index==0xffffffffu) { break; }
          rasterIndices[team*RASTER_TEAM+i]=index; rasterCounts[team]++;
        }
      }
      candidates+=rasterCounts[team];
    }
    var live=0u;
    if (RASTER_PACKET==1u) { live=workgroupUniformLoad(&rasterCounts[0]); }
    else {
      workgroupBarrier();
      if (lane==0u) { rasterLive=rasterCounts[0]+rasterCounts[1]+rasterCounts[2]+rasterCounts[3]; }
      live=workgroupUniformLoad(&rasterLive);
    }
    if (live==0u) { break; }
    let count=rasterCounts[team];
    if (thread<count) { rasterMasks[lane]=rasterTriangle(rasterIndices[lane],frame); }
    workgroupBarrier();
    if (thread==0u) { for(var i=0u;i<count;i++) { mask |= rasterMasks[team*RASTER_TEAM+i]; } }
    workgroupBarrier();
  }
  if (thread==0u && pixel!=0xffffffffu) {
    if (frame.valid!=0u) { storeRaster(pixel,frame,mask,candidates); }
    else { mapResults[pixel]=MapResult(vec4<f32>(0),vec4<u32>(0)); }
  }
}
