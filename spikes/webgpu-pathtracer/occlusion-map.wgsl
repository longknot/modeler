// Appended to trace.wgsl. One specialized workgroup builds one angular map.
override MAP_EDGE: u32 = 8u;
override TRIANGLE_BATCH: u32 = 1u;
struct MapResult { radiance: vec4<f32>, bits: vec4<u32> }
@group(0) @binding(7) var<storage, read_write> mapResults: array<MapResult>;
@group(1) @binding(0) var<uniform> mapRange: vec4<u32>;

fn mapOrigin(h: PrimaryHit) -> vec3<f32> {
  let direction=normalize(state.lightPosition.xyz-h.position.xyz);
  return h.position.xyz+h.geometric.xyz*select(-EPSILON,EPSILON,dot(h.geometric.xyz,direction)>=0.0);
}
fn mapCell(origin: vec3<f32>, pixel: u32, cell: u32) -> LightSample {
  let u=(f32(cell%MAP_EDGE)+random(pixel,state.size.w,0u,6u))/f32(MAP_EDGE);
  let v=(f32(cell/MAP_EDGE)+random(pixel,state.size.w,0u,7u))/f32(MAP_EDGE);
  return sampleLight(origin,u,v);
}
fn coneBounds(node: BvhNode, origin: vec3<f32>, axis: vec3<f32>, distance: f32) -> bool {
  let center=(node.lower+node.upper)*0.5-origin;
  let boundRadius=length((node.upper-node.lower)*0.5);
  let axial=dot(center,axis);
  if (axial+boundRadius < -EPSILON || axial-boundRadius > distance+state.lightPosition.w+EPSILON) { return false; }
  let radial=sqrt(max(0.0,dot(center,center)-axial*axial));
  let sine=min(state.lightPosition.w/distance,1.0);
  let cosine=sqrt(max(0.0,1.0-sine*sine));
  return radial*cosine-axial*sine <= boundRadius+EPSILON;
}
fn edge(a: vec2<f32>, b: vec2<f32>, p: vec2<f32>) -> f32 {
  return (b.x-a.x)*(p.y-a.y)-(b.y-a.y)*(p.x-a.x);
}
var<workgroup> mapHit: PrimaryHit;
var<workgroup> origin: vec3<f32>;
var<workgroup> axis: vec3<f32>;
var<workgroup> tangent: vec3<f32>;
var<workgroup> bitangent: vec3<f32>;
var<workgroup> centerDistance: f32;
var<workgroup> mapActive: u32;
var<workgroup> candidate: u32;
var<workgroup> candidateCount: u32;
struct Projection { points: array<vec2<f32>,3>, kind: u32, plane: vec4<f32> }
var<workgroup> projections: array<Projection,TRIANGLE_BATCH>;
var<workgroup> candidates: array<u32,TRIANGLE_BATCH>;
var<workgroup> batchCount: u32;
// Only lane zero uses the traversal cursor. Both loops share the same iterator.
var<private> nextNode: u32;
var<private> nextFirst: u32;
var<private> nextCount: u32;
var<private> nextBrute: u32;
fn nextCandidate(origin: vec3<f32>, axis: vec3<f32>, distance: f32) -> u32 {
  if ((state.options.w & 1u)==0u) {
    if (nextBrute>=state.size.z) { return 0xffffffffu; }
    let result=nextBrute; nextBrute++; return result;
  }
  loop {
    if (nextCount>0u) { let result=triangleIndices[nextFirst]; nextFirst++; nextCount--; return result; }
    if (nextNode>=arrayLength(&nodes)) { return 0xffffffffu; }
    let bound=nodes[nextNode];
    if (!coneBounds(bound,origin,axis,distance)) { nextNode=bound.escape; continue; }
    nextCount=bound.leaf & 7u;
    if (nextCount==0u) { nextNode++; } else { nextFirst=bound.leaf >> 3u; nextNode=bound.escape; }
  }
  return 0xffffffffu;
}
var<workgroup> remaining: atomic<u32>;
var<workgroup> colors: array<vec3<f32>,64>;
var<workgroup> covered: array<u32,64>;

fn prepareProjection(index: u32) -> Projection {
  var result: Projection;
  let tri=triangles[index];
  let a=tri.a.position.xyz-origin; let b=tri.b.position.xyz-origin; let c=tri.c.position.xyz-origin;
  let n=cross(b-a,c-a); result.plane=vec4<f32>(n,dot(n,a));
  let z=vec3<f32>(dot(a,axis),dot(b,axis),dot(c,axis));
  result.kind=1u;
  if (max(max(z.x,z.y),z.z)<=0.0) { result.kind=0u; return result; }
  if (min(min(z.x,z.y),z.z)<=EPSILON) { result.kind=2u; return result; }
  result.points[0]=vec2<f32>(dot(a,tangent),dot(a,bitangent))/z.x;
  result.points[1]=vec2<f32>(dot(b,tangent),dot(b,bitangent))/z.y;
  result.points[2]=vec2<f32>(dot(c,tangent),dot(c,bitangent))/z.z;
  if (abs(edge(result.points[0],result.points[1],result.points[2]))<1e-12) { result.kind=2u; }
  return result;
}
fn coveredByProjection(uv: vec2<f32>, light: LightSample, index: u32, projection: Projection) -> bool {
  if (projection.kind==0u) { return false; }
  if (projection.kind==2u) {
    return intersectTriangle(index,origin,light.direction,Hit(light.distance-2.0*EPSILON,0xffffffffu,vec2<f32>(0))).triangle!=0xffffffffu;
  }
  let points=projection.points;
  let e=vec3<f32>(edge(points[0],points[1],uv),edge(points[1],points[2],uv),edge(points[2],points[0],uv));
  // Close edge cases use the same predicate as the reference; other cells need
  // only projected coverage and a ray-plane depth, not a scene traversal.
  if (min(min(abs(e.x),abs(e.y)),abs(e.z))<1e-7) {
    return intersectTriangle(index,origin,light.direction,Hit(light.distance-2.0*EPSILON,0xffffffffu,vec2<f32>(0))).triangle!=0xffffffffu;
  }
  if (!(all(e>=vec3<f32>(0)) || all(e<=vec3<f32>(0)))) { return false; }
  let denominator=dot(projection.plane.xyz,light.direction);
  if (abs(denominator)<1e-8) { return false; }
  let distance=projection.plane.w/denominator;
  return distance>EPSILON && distance<light.distance-2.0*EPSILON;
}
@compute @workgroup_size(MAP_EDGE,MAP_EDGE)
fn projectMap(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
  let pixel=mapRange.x+group.x;
  if (group.x>=mapRange.y) { return; }
  if (lane==0u) {
    mapHit=primaryHits[pixel]; mapActive=0u; candidateCount=0u; atomicStore(&remaining,MAP_EDGE*MAP_EDGE);
    let delta=state.lightPosition.xyz-mapHit.position.xyz;
    if (mapHit.position.w!=0.0 && mapHit.albedo.w==0.0 && length(delta)>state.lightPosition.w+EPSILON) {
      origin=mapOrigin(mapHit); let d=state.lightPosition.xyz-origin; centerDistance=length(d);
      if (centerDistance>state.lightPosition.w+EPSILON && state.lightPosition.w>0.0) {
        axis=d/centerDistance;
        let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(axis.y)>0.9);
        tangent=normalize(cross(helper,axis)); bitangent=cross(axis,tangent); mapActive=1u;
      }
    }
  }
  if (workgroupUniformLoad(&mapActive)==0u) {
    if (lane==0u) { mapResults[pixel]=MapResult(vec4<f32>(0),vec4<u32>(0)); }
    return;
  }
  let light=mapCell(origin,pixel,lane);
  let uv=vec2<f32>(dot(light.direction,tangent),dot(light.direction,bitangent))/dot(light.direction,axis);
  var blocked=false;
  if (TRIANGLE_BATCH==1u) {
    // Reference: one triangle and the original two barriers per iteration.
    loop {
      if (lane==0u) {
        candidate=0xffffffffu;
        if (atomicLoad(&remaining)>0u) { candidate=nextCandidate(origin,axis,centerDistance); }
        if (candidate!=0xffffffffu) { projections[0]=prepareProjection(candidate); candidateCount++; }
      }
      let index=workgroupUniformLoad(&candidate);
      if (index==0xffffffffu) { break; }
      if (!blocked && coveredByProjection(uv,light,index,projections[0])) {
        blocked=true; atomicSub(&remaining,1u);
      }
      workgroupBarrier();
    }
  } else {
    loop {
      if (lane==0u) {
        batchCount=0u;
        if (atomicLoad(&remaining)>0u) {
          for (var i=0u;i<TRIANGLE_BATCH;i++) {
            let index=nextCandidate(origin,axis,centerDistance);
            if (index==0xffffffffu) { break; }
            candidates[i]=index; batchCount++;
          }
        }
        candidateCount+=batchCount;
      }
      let count=workgroupUniformLoad(&batchCount);
      if (count==0u) { break; }
      if (lane<count) { projections[lane]=prepareProjection(candidates[lane]); }
      workgroupBarrier();
      let wasBlocked=blocked;
      for (var i=0u;i<count && !blocked;i++) {
        blocked=coveredByProjection(uv,light,candidates[i],projections[i]);
      }
      if (blocked && !wasBlocked) { atomicSub(&remaining,1u); }
      workgroupBarrier();
    }
  }
  covered[lane]=u32(blocked);
  colors[lane]=select(mapHit.albedo.xyz/PI*light.radianceOverPdf*max(dot(mapHit.normal.xyz,light.direction),0.0)/f32(MAP_EDGE*MAP_EDGE),vec3<f32>(0),blocked);
  workgroupBarrier();
  if (lane==0u) {
    var bits=vec2<u32>(0); var sum=vec3<f32>(0);
    for(var cell=0u;cell<MAP_EDGE*MAP_EDGE;cell++) { bits[cell/32u] |= covered[cell] << (cell%32u); sum+=colors[cell]; }
    var mean=sum;
    if (state.size.w>0u) {
      mean=mapResults[pixel].radiance.xyz+(sum-mapResults[pixel].radiance.xyz)/f32(state.size.w+1u);
    }
    mapResults[pixel]=MapResult(vec4<f32>(mean,0),vec4<u32>(bits,1u,candidateCount));
  }
}
@compute @workgroup_size(8,8)
fn combineMap(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=state.size.x || id.y>=state.size.y) { return; }
  let pixel=id.y*state.size.x+id.x;
  accumulation[pixel]+=vec4<f32>(mapResults[pixel].radiance.xyz*cameraWeight(),0);
}
