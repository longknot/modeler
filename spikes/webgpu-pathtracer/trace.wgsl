// Throwaway single-kernel transport. No production ABI or material promises.
struct Vertex { position: vec4<f32>, normal: vec4<f32>, color: vec4<f32> }
struct Triangle { a: Vertex, b: Vertex, c: Vertex }
struct State {
  inverseViewProjection: mat4x4<f32>, lightPosition: vec4<f32>, lightColor: vec4<f32>, // position.w = radius
  size: vec4<u32>, // width, height, triangle count, sample index
  options: vec4<u32>, // budget, shadows, seed, flags: bit0 BVH, bit1 any-hit; bits8..11 grid width, bits12..15 camera index
}
struct BvhNode { lower: vec3<f32>, escape: u32, upper: vec3<f32>, leaf: u32 }
struct PrimaryHit { position: vec4<f32>, normal: vec4<f32>, geometric: vec3<f32>, triangle: u32, albedo: vec4<f32> }
override DEFER_PRIMARY: bool = false;
@group(0) @binding(0) var<storage, read> triangles: array<Triangle>;
@group(0) @binding(1) var<storage, read_write> accumulation: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> state: State;
@group(0) @binding(4) var<storage, read> nodes: array<BvhNode>;
@group(0) @binding(5) var<storage, read> triangleIndices: array<u32>;
@group(0) @binding(6) var<storage, read_write> primaryHits: array<PrimaryHit>;
const PI = 3.14159265359;
const EPSILON = 0.0001;
const ENVIRONMENT = vec3<f32>(0.025, 0.03, 0.04);

fn hash(value: u32) -> u32 {
  var x = value; x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu; return x ^ (x >> 16u);
}
fn cameraGrid() -> u32 { return (state.options.w >> 8u) & 15u; }
fn cameraIndex() -> u32 { return (state.options.w >> 12u) & 15u; }
fn cameraWeight() -> f32 { let g=max(1u,cameraGrid()); return 1.0/f32(g*g); }
// Sampling pattern extension point: regular strata centers, row-major.
fn cameraSampleOffset(grid: u32, index: u32) -> vec2<f32> {
  return (vec2<f32>(f32(index%grid),f32(index/grid))+0.5)/f32(grid);
}
fn random(pixel: u32, sampleIndex: u32, bounce: u32, dimension: u32) -> f32 {
  let stream=pixel ^ select(0u,hash(cameraIndex()*0x85ebca6bu),cameraIndex()>0u);
  let bits = hash(stream ^ hash(sampleIndex + 0x9e3779b9u) ^
    hash(bounce + dimension * 17u) ^ hash(state.options.z));
  return f32(bits >> 8u) * (1.0 / 16777216.0);
}
struct Hit { distance: f32, triangle: u32, barycentric: vec2<f32> }
// Stable sphere roots; t is a ray parameter and directions need not be unit length.
fn intersectBall(i: u32, origin: vec3<f32>, direction: vec3<f32>, previous: Hit) -> Hit {
  let ball=triangles[i].a; let offset=origin-ball.position.xyz;
  let a=dot(direction,direction); if (a<=0.0) { return previous; }
  let h=dot(offset,direction); let perpendicular=cross(offset,direction);
  let discriminant=ball.position.w*ball.position.w*a-dot(perpendicular,perpendicular);
  if (discriminant<0.0) { return previous; }
  let root=sqrt(discriminant); let q=-h-select(-root,root,h>=0.0);
  var first=-h/a; var second=first;
  if (q!=0.0) { first=q/a; second=(dot(offset,offset)-ball.position.w*ball.position.w)/q; }
  let near=min(first,second); let far=max(first,second);
  let distance=select(far,near,near>EPSILON);
  if (distance>EPSILON && (distance<previous.distance || (distance==previous.distance && i<previous.triangle && previous.triangle!=0xffffffffu))) {
    return Hit(distance,i,vec2<f32>(0));
  }
  return previous;
}
fn intersectTriangle(i: u32, origin: vec3<f32>, direction: vec3<f32>, previous: Hit) -> Hit {
    if (triangles[i].a.normal.w>=2.0) { return intersectBall(i,origin,direction,previous); }
    var hit = previous;
    let tri = triangles[i]; let edge1 = tri.b.position.xyz - tri.a.position.xyz;
    let edge2 = tri.c.position.xyz - tri.a.position.xyz;
    let p = cross(direction, edge2); let determinant = dot(edge1, p);
    if (abs(determinant) < 1e-8) { return hit; }
    let inverse = 1.0 / determinant; let t = origin - tri.a.position.xyz;
    let u = dot(t, p) * inverse; if (u < 0.0 || u > 1.0) { return hit; }
    let q = cross(t, edge1); let v = dot(direction, q) * inverse;
    if (v < 0.0 || u + v > 1.0) { return hit; }
    let distance = dot(edge2, q) * inverse;
    if (distance > EPSILON && (distance < hit.distance || (distance == hit.distance && i < hit.triangle && hit.triangle != 0xffffffffu))) {
      hit = Hit(distance, i, vec2<f32>(u,v));
    }
    return hit;
}
fn intersectsBox(node: BvhNode, origin: vec3<f32>, direction: vec3<f32>, limit: f32) -> bool {
  var near = EPSILON; var far = limit;
  for (var axis = 0u; axis < 3u; axis++) {
    if (direction[axis] == 0.0) {
      if (origin[axis] < node.lower[axis] || origin[axis] > node.upper[axis]) { return false; }
    } else {
      let a = (node.lower[axis]-origin[axis])/direction[axis];
      let b = (node.upper[axis]-origin[axis])/direction[axis];
      near=max(near,min(a,b)); far=min(far,max(a,b));
      if (near>far) { return false; }
    }
  }
  return true;
}
fn intersectScene(origin: vec3<f32>, direction: vec3<f32>, limit: f32, stopAtFirst: bool) -> Hit {
  var hit = Hit(limit, 0xffffffffu, vec2<f32>(0.0));
  if ((state.options.w & 1u) == 0u) {
    for (var i = 0u; i < state.size.z; i++) {
      hit=intersectTriangle(i,origin,direction,hit);
      if (stopAtFirst && hit.triangle!=0xffffffffu) { return hit; }
    }
    return hit;
  }
  var index=0u;
  // Every node either advances to its child or escapes its entire subtree.
  while (index<arrayLength(&nodes)) {
    let node=nodes[index];
    if (!intersectsBox(node,origin,direction,hit.distance)) { index=node.escape; continue; }
    let count=node.leaf & 7u;
    if (count==0u) { index++; continue; }
    let first=node.leaf >> 3u;
    for (var offset=0u; offset<count; offset++) {
      hit=intersectTriangle(triangleIndices[first+offset],origin,direction,hit);
      if (stopAtFirst && hit.triangle!=0xffffffffu) { return hit; }
    }
    index=node.escape;
  }
  return hit;
}
fn closest(origin: vec3<f32>, direction: vec3<f32>, limit: f32) -> Hit {
  return intersectScene(origin,direction,limit,false);
}
fn occluded(origin: vec3<f32>, direction: vec3<f32>, limit: f32) -> bool {
  return intersectScene(origin,direction,limit,(state.options.w & 2u)!=0u).triangle!=0xffffffffu;
}
struct Surface {
  position: vec3<f32>, normal: vec3<f32>, geometricNormal: vec3<f32>,
  albedo: vec3<f32>, frontFacing: bool, material: u32,
}
fn surfaceAt(hit: Hit, origin: vec3<f32>, direction: vec3<f32>) -> Surface {
  if (triangles[hit.triangle].a.normal.w>=2.0) {
    let ball=triangles[hit.triangle].a;
    let position=origin+direction*hit.distance;
    let geometric=normalize(position-ball.position.xyz);
    let front=dot(geometric,direction)<0.0;
    return Surface(position,select(-geometric,geometric,front),geometric,
      clamp(ball.color.xyz,vec3<f32>(0),vec3<f32>(1)),front,u32(ball.normal.w)&1u);
  }
  let tri = triangles[hit.triangle]; let bary = vec3<f32>(1.0-hit.barycentric.x-hit.barycentric.y, hit.barycentric);
  let geometric = normalize(cross(tri.b.position.xyz-tri.a.position.xyz, tri.c.position.xyz-tri.a.position.xyz));
  var normal = tri.a.normal.xyz*bary.x + tri.b.normal.xyz*bary.y + tri.c.normal.xyz*bary.z;
  if (dot(normal,normal) < 1e-12) { normal=geometric; } else { normal=normalize(normal); }
  let front = dot(geometric,direction) < 0.0;
  if (dot(normal,geometric) < 0.0) { normal = -normal; }
  if (!front) { normal = -normal; }
  let color = tri.a.color.xyz*bary.x + tri.b.color.xyz*bary.y + tri.c.color.xyz*bary.z;
  return Surface(origin+direction*hit.distance, normal, geometric, clamp(color,vec3<f32>(0),vec3<f32>(1)), front, u32(tri.a.normal.w));
}
fn offsetOrigin(surface: Surface, direction: vec3<f32>) -> vec3<f32> {
  return surface.position + surface.geometricNormal * select(-EPSILON, EPSILON, dot(direction,surface.geometricNormal)>=0.0);
}
// Extension boundary: reflection/refraction can supply another scattering sample.
struct Scatter { direction: vec3<f32>, weight: vec3<f32>, pdf: f32, event: u32 }
fn sampleDiffuse(surface: Surface, u: f32, v: f32) -> Scatter {
  let radius=sqrt(u); let angle=2.0*PI*v;
  let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(surface.normal.y)>0.9);
  let tangent=normalize(cross(helper,surface.normal)); let bitangent=cross(surface.normal,tangent);
  let cosine=sqrt(1.0-u);
  let direction=normalize(tangent*radius*cos(angle)+bitangent*radius*sin(angle)+surface.normal*cosine);
  // Lambertian f*cos/pdf simplifies to albedo. Retain pdf/event explicitly.
  return Scatter(direction,surface.albedo,cosine/PI,0u);
}
fn sampleSurface(surface: Surface, incoming: vec3<f32>, u: f32, v: f32) -> Scatter {
  if (surface.material==1u) {
    // Delta event: pdf is its discrete selection probability, not a solid-angle density.
    return Scatter(normalize(reflect(incoming,surface.geometricNormal)),surface.albedo,1.0,1u);
  }
  return sampleDiffuse(surface,u,v);
}
// The light is visible after delta reflection. Diffuse paths retain explicit light sampling.
fn reflectedEmitter(origin: vec3<f32>, direction: vec3<f32>, limit: f32) -> vec4<f32> {
  let radius=state.lightPosition.w;
  // Below the intersection tolerance the emitter follows the point-light convention.
  if (radius<=EPSILON) { return vec4<f32>(0); }
  let delta=state.lightPosition.xyz-origin;
  let along=dot(delta,direction);
  let perpendicular=cross(delta,direction);
  let discriminant=radius*radius-dot(perpendicular,perpendicular);
  if (discriminant<0.0) { return vec4<f32>(0); }
  let root=sqrt(discriminant);
  var distance=along-root;
  if (distance<=EPSILON) { distance=along+root; }
  if (distance<=EPSILON || distance>=limit) { return vec4<f32>(0); }
  let outward=dot(origin+direction*distance-state.lightPosition.xyz,direction)<0.0;
  let radiance=select(vec3<f32>(0),state.lightColor.xyz/(PI*radius*radius),outward);
  return vec4<f32>(radiance,distance);
}
struct LightSample { direction: vec3<f32>, distance: f32, radianceOverPdf: vec3<f32> }
fn sampleLight(position: vec3<f32>, u: f32, v: f32) -> LightSample {
  let delta=state.lightPosition.xyz-position; let distanceSquared=dot(delta,delta);
  let distance=sqrt(distanceSquared); let radius=state.lightPosition.w;
  if (distance<=radius+EPSILON) {
    // Outward-only emitter: no direct illumination on/inside its surface.
    return LightSample(vec3<f32>(0,1,0),0.0,vec3<f32>(0));
  }
  let axis=delta/distance;
  if (radius==0.0) { return LightSample(axis,distance,state.lightColor.rgb/distanceSquared); }
  // Uniform solid-angle sampling of the visible sphere. Stable 1-cos(thetaMax).
  let sinSquaredMax=min(radius*radius/distanceSquared,1.0);
  let cosMax=sqrt(1.0-sinSquaredMax);
  let oneMinusCosMax=sinSquaredMax/(1.0+cosMax);
  let oneMinusCos=u*oneMinusCosMax;
  let cosine=1.0-oneMinusCos;
  let sine=sqrt(oneMinusCos*(2.0-oneMinusCos)); let angle=2.0*PI*v;
  let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(axis.y)>0.9);
  let tangent=normalize(cross(helper,axis)); let bitangent=cross(axis,tangent);
  let direction=normalize(axis*cosine+(tangent*cos(angle)+bitangent*sin(angle))*sine);
  let perpendicular=cross(delta,direction);
  let targetDistance=dot(delta,direction)-sqrt(max(0.0,radius*radius-dot(perpendicular,perpendicular)));
  // Preserve point total power: Phi=4*pi*I; sphere Le=I/(pi*r^2).
  // Le/pdf = Le*2*pi*(1-cosMax) = 2*I/(d^2*(1+cosMax)).
  let weight=2.0*state.lightColor.rgb/(distanceSquared*(1.0+cosMax));
  return LightSample(direction,targetDistance,weight);
}
fn directLighting(surface:Surface, pixel:u32, sampleIndex:u32, bounce:u32, throughput:vec3<f32>) -> vec3<f32> {
    let light=sampleLight(surface.position,random(pixel,sampleIndex,bounce,4u),random(pixel,sampleIndex,bounce,5u));
    let cosine=max(dot(surface.normal,light.direction),0.0);
    if (cosine>0.0 && light.distance>2.0*EPSILON) {
      var visible=true;
      if (state.options.y!=0u) {
        visible=!occluded(offsetOrigin(surface,light.direction),light.direction,light.distance-2.0*EPSILON);
      }
      if (visible) { return throughput*surface.albedo/PI*light.radianceOverPdf*cosine; }
    }
  return vec3<f32>(0);
}
fn trace(originIn: vec3<f32>, directionIn: vec3<f32>, farLimit: f32, pixel: u32) -> vec3<f32> {
  var origin=originIn; var direction=directionIn; var limit=farLimit;
  var throughput=vec3<f32>(1); var radiance=vec3<f32>(0);
  var previousEvent=0u;
  for (var bounce=0u; bounce<state.options.x; bounce++) {
    var surface: Surface;
    if (DEFER_PRIMARY && bounce==0u) {
      let h=primaryHits[pixel];
      if (h.position.w==0.0) { radiance+=throughput*ENVIRONMENT; break; }
      surface=Surface(h.position.xyz,h.normal.xyz,h.geometric.xyz,h.albedo.xyz,h.normal.w!=0.0,u32(h.albedo.w));
    } else {
      let hit=closest(origin,direction,limit);
      if (previousEvent==1u) {
        let emitter=reflectedEmitter(origin,direction,hit.distance);
        if (emitter.w>0.0) { radiance+=throughput*emitter.xyz; break; }
      }
      if (hit.triangle==0xffffffffu) { radiance+=throughput*ENVIRONMENT; break; }
      surface=surfaceAt(hit,origin,direction);
    }
    if ((!DEFER_PRIMARY || bounce>0u) && surface.material==0u) {
      radiance+=directLighting(surface,pixel,state.size.w,bounce,throughput);
    }
    if (bounce+1u==state.options.x) { break; }
    let scatter=sampleSurface(surface,direction,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));
    previousEvent=scatter.event;
    throughput*=scatter.weight; direction=scatter.direction;
    origin=offsetOrigin(surface,direction); limit=1e20;
  }
  return radiance;
}
struct CameraRay { origin: vec3<f32>, direction: vec3<f32>, limit: f32 }
fn cameraRay(id: vec2<u32>, pixel: u32, sampleIndex: u32) -> CameraRay {
  var jitter=vec2<f32>(random(pixel,sampleIndex,0u,0u),random(pixel,sampleIndex,0u,1u));
  if (cameraGrid()>0u) { jitter=cameraSampleOffset(cameraGrid(),cameraIndex()); }
  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);
  let ndc=vec2<f32>(2.0*uv.x-1.0,1.0-2.0*uv.y);
  let nearH=state.inverseViewProjection*vec4<f32>(ndc,-1,1);
  let farH=state.inverseViewProjection*vec4<f32>(ndc,1,1);
  let nearPoint=nearH.xyz/nearH.w; let farPoint=farH.xyz/farH.w;
  let delta=farPoint-nearPoint;
  return CameraRay(nearPoint,normalize(delta),length(delta));
}
@compute @workgroup_size(8,8)
fn capturePrimary(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=state.size.x || id.y>=state.size.y) { return; }
  let pixel=id.y*state.size.x+id.x;
  primaryHits[pixel].position.w=0.0;
  let ray=cameraRay(id.xy,pixel,0u);
  let hit=closest(ray.origin,ray.direction,ray.limit);
  if (hit.triangle==0xffffffffu) { return; }
  let surface=surfaceAt(hit,ray.origin,ray.direction);
  primaryHits[pixel]=PrimaryHit(vec4<f32>(surface.position,1),
    vec4<f32>(surface.normal,f32(surface.frontFacing)),surface.geometricNormal,hit.triangle,vec4<f32>(surface.albedo,f32(surface.material)));
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=state.size.x || id.y>=state.size.y) { return; }
  let pixel=id.y*state.size.x+id.x;
  let ray=cameraRay(id.xy,pixel,select(state.size.w,0u,DEFER_PRIMARY));
  let radiance=trace(ray.origin,ray.direction,ray.limit,pixel);
  let retain=state.size.w>0u || (DEFER_PRIMARY && cameraIndex()>0u);
  let weight=select(1.0,cameraWeight(),DEFER_PRIMARY);
  let count=select(1.0,f32(cameraIndex()+1u==cameraGrid()*cameraGrid()),DEFER_PRIMARY);
  accumulation[pixel]=select(vec4<f32>(0),accumulation[pixel],retain)+vec4<f32>(radiance*weight,count);
}
