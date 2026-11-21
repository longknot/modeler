// Experimental terminal one-bounce surfel approximation. Not conservative visibility.
override USE_DIFFUSE_PROXIES: bool = false;
override PROXY_ANGLE: f32 = 0.2;
override PROXY_LIGHT_SAMPLES: u32 = 4u;
struct DiffuseSummary {
  position:vec4<f32>, normal:vec4<f32>, albedo:vec4<f32>, front:vec4<f32>, back:vec4<f32>,
}
@group(2) @binding(0) var<storage,read_write> diffuseSummaries:array<DiffuseSummary>;
struct DiffuseProxyHit { hit:Hit, node:u32, coverage:f32 }
fn closestDiffuseProxy(origin:vec3<f32>, direction:vec3<f32>, limit:f32, angle:f32) -> DiffuseProxyHit {
  var result=DiffuseProxyHit(Hit(limit,0xffffffffu,vec2<f32>(0)),0xffffffffu,0.0);
  // Node count is finite and the preorder cursor strictly advances.
  for(var index=0u;index<arrayLength(&nodes);) {
    let node=nodes[index];
    if (!intersectsBox(node,origin,direction,result.hit.distance)) { index=node.escape; continue; }
    let summary=diffuseSummaries[index];
    let extent=node.upper-node.lower;
    let center=(node.upper+node.lower)*0.5;
    let distance=length(center-origin);
    let outside=any(origin<node.lower) || any(origin>node.upper);
    if(summary.front.w==1.0 && outside && distance>EPSILON && length(extent)/distance<=angle) {
      let denominator=dot(summary.normal.xyz,direction);
      if(abs(denominator)>1e-8) {
        let depth=dot(summary.position.xyz-origin,summary.normal.xyz)/denominator;
        let point=origin+direction*depth;
        let projected=dot(abs(direction),vec3<f32>(extent.y*extent.z,extent.x*extent.z,extent.x*extent.y));
        let coverage=clamp(summary.position.w*abs(denominator)/max(projected,1e-20),0.0,1.0);
        let wins=depth<result.hit.distance || (depth==result.hit.distance && result.node!=0xffffffffu && index<result.node);
        if(depth>EPSILON && wins && all(point>=node.lower) && all(point<=node.upper) && coverage>=0.05) {
          result=DiffuseProxyHit(Hit(depth,0xfffffffeu,vec2<f32>(0)),index,coverage);
          index=node.escape; continue;
        }
      }
    }
    let count=node.leaf & 7u;
    if(count==0u) { index++; continue; }
    let first=node.leaf>>3u;
    for(var i=0u;i<count;i++) {
      let hit=intersectTriangle(triangleIndices[first+i],origin,direction,result.hit);
      if(hit.triangle!=result.hit.triangle) { result=DiffuseProxyHit(hit,0xffffffffu,0.0); }
    }
    index=node.escape;
  }
  return result;
}
fn diffuseProxyRadiance(query:DiffuseProxyHit, direction:vec3<f32>) -> vec3<f32> {
  let summary=diffuseSummaries[query.node];
  let lighting=select(summary.back.xyz,summary.front.xyz,dot(summary.normal.xyz,-direction)>=0.0);
  return query.coverage*lighting+(1.0-query.coverage)*ENVIRONMENT;
}
@compute @workgroup_size(64)
fn shadeDiffuseSummaries(@builtin(global_invocation_id) id:vec3<u32>) {
  if(id.x>=arrayLength(&diffuseSummaries)) { return; }
  let summary=diffuseSummaries[id.x];
  if(summary.front.w!=1.0) { return; }
  var front=vec3<f32>(0); var back=vec3<f32>(0);
  for(var sample=0u;sample<PROXY_LIGHT_SAMPLES;sample++) {
    var surface=surfaceAt(Hit(0.0,u32(summary.albedo.w),vec2<f32>(1.0/3.0)),summary.position.xyz,-summary.normal.xyz);
    surface.albedo=summary.albedo.xyz;
    front+=directLighting(surface,id.x,sample,1u,vec3<f32>(1));
    surface=surfaceAt(Hit(0.0,u32(summary.albedo.w),vec2<f32>(1.0/3.0)),summary.position.xyz,summary.normal.xyz);
    surface.albedo=summary.albedo.xyz;
    back+=directLighting(surface,id.x,sample,1u,vec3<f32>(1));
  }
  diffuseSummaries[id.x].front=vec4<f32>(front/f32(PROXY_LIGHT_SAMPLES),1);
  diffuseSummaries[id.x].back=vec4<f32>(back/f32(PROXY_LIGHT_SAMPLES),summary.back.w);
}
