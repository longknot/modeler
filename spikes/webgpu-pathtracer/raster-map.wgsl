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
  if (hit.position.w==0.0 || state.lightPosition.w<=0.0) { return frame; }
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
var<workgroup> rasterFrame: RasterFrame;
var<workgroup> rasterMask: vec2<u32>;
var<workgroup> rasterCount: u32;
var<workgroup> rasterCandidates: u32;
var<workgroup> rasterIndices: array<u32,8>;
var<workgroup> rasterMasks: array<vec2<u32>,8>;
@compute @workgroup_size(8)
fn rasterTeams(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  if (group.x>=mapRange.y) { return; }
  let pixel=mapRange.x+group.x;
  if (lane==0u) { rasterFrame=makeRasterFrame(pixel); rasterMask=vec2<u32>(0); rasterCandidates=0u; }
  if (workgroupUniformLoad(&rasterFrame.valid)==0u) {
    if (lane==0u) { mapResults[pixel]=MapResult(vec4<f32>(0),vec4<u32>(0)); } return;
  }
  loop {
    if (lane==0u) {
      rasterCount=0u;
      if (!all(rasterMask==diskMask())) {
        for(var i=0u;i<8u;i++) {
          let index=nextCandidate(rasterFrame.origin,rasterFrame.axis,rasterFrame.distance);
          if (index==0xffffffffu) { break; }
          rasterIndices[i]=index; rasterCount++;
        }
      }
      rasterCandidates+=rasterCount;
    }
    let count=workgroupUniformLoad(&rasterCount);
    if (count==0u) { break; }
    if (lane<count) { rasterMasks[lane]=rasterTriangle(rasterIndices[lane],rasterFrame); }
    workgroupBarrier();
    if (lane==0u) { for(var i=0u;i<count;i++) { rasterMask |= rasterMasks[i]; } }
    workgroupBarrier();
  }
  if (lane==0u) { storeRaster(pixel,rasterFrame,rasterMask,rasterCandidates); }
}
