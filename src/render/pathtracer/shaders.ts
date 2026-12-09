import { NATIVE_TINT_WGSL } from '../color-tints.js';
import { DIELECTRIC_SHADER } from './dielectric.js';
import { CONSTANT_ENVIRONMENT_SHADER, MAPPED_ENVIRONMENT_SHADER } from './environment-shader.js';
import { GLOSS_SHADER } from './gloss-shaders.js';
import { PHOTON_SHADER } from './photon-shaders.js';
import { REFLECTION_TARGET_SHADER } from './reflection-target-shaders.js';
export function createTraceShader(environmentMap = false): string {
  return `// Production diffuse baseline, derived from the isolated spike transport.
struct Vertex { position: vec4<f32>, normal: vec4<f32>, color: vec4<f32> }
struct Triangle { a: Vertex, b: Vertex, c: Vertex }
struct State {
  inverseViewProjection: mat4x4<f32>, lightPosition: vec4<f32>, lightColor: vec4<f32>, // position.w = radius
  size: vec4<u32>, // width, height, triangle count, sample index
  options: vec4<u32>, // budget, shadows, seed, flags: bit0 BVH, bit1 any-hit; bits8..11 grid width, bits12..15 camera index
  lights:array<vec4<f32>,4>, powers:array<vec4<f32>,4>, environment:vec4<f32>, boneInfo:vec4<u32>,
}
struct BvhNode { lower: vec3<f32>, escape: u32, upper: vec3<f32>, leaf: u32 }
struct PrimaryHit { position: vec4<f32>, normal: vec4<f32>, geometric: vec3<f32>, triangle: u32, albedo: vec4<f32> }
override SUPPRESS_FRESNEL: bool = false;
override NORMAL_MAPS: bool = false;
override ISOLATE_INDIRECT: bool = false;
override DEFER_PRIMARY: bool = false;
@group(0) @binding(0) var<storage, read> triangles: array<Triangle>;
@group(0) @binding(1) var<storage, read_write> accumulation: array<vec4<f32>>;
@group(0) @binding(3) var<uniform> state: State;
@group(0) @binding(4) var<storage, read> nodes: array<BvhNode>;
@group(0) @binding(5) var<storage, read> triangleIndices: array<u32>;
@group(0) @binding(6) var<storage,read> attributes:array<vec4<u32>>;
@group(0) @binding(7) var<storage,read> materials:array<vec4<f32>>;
@group(0) @binding(9) var<storage,read> normalMaps:array<vec4<f32>>;
fn boneMatrix(i:u32)->mat4x4<f32> {
 if(i>=state.boneInfo.y){return mat4x4<f32>();}
 let p=state.boneInfo.x+i*4u;
 return mat4x4<f32>(bitcast<vec4<f32>>(attributes[p]),bitcast<vec4<f32>>(attributes[p+1u]),bitcast<vec4<f32>>(attributes[p+2u]),bitcast<vec4<f32>>(attributes[p+3u]));
}
fn worldTriangle(i:u32)->Triangle {
 var t=triangles[i];if(t.a.normal.w>=2.0){return t;}
 let ids=attributes[i];let a=boneMatrix(ids.x);let b=boneMatrix(ids.y);let c=boneMatrix(ids.z);
 t.a.position=a*t.a.position;t.b.position=b*t.b.position;t.c.position=c*t.c.position;
 t.a.normal=vec4<f32>(mat3x3<f32>(a[0].xyz,a[1].xyz,a[2].xyz)*t.a.normal.xyz,t.a.normal.w);
 t.b.normal=vec4<f32>(mat3x3<f32>(b[0].xyz,b[1].xyz,b[2].xyz)*t.b.normal.xyz,t.b.normal.w);
 t.c.normal=vec4<f32>(mat3x3<f32>(c[0].xyz,c[1].xyz,c[2].xyz)*t.c.normal.xyz,t.c.normal.w);return t;
}
const PI = 3.14159265359;
const EPSILON = 0.0001;
const ENVIRONMENT = vec3<f32>(0.025, 0.03, 0.04);
${environmentMap ? MAPPED_ENVIRONMENT_SHADER : CONSTANT_ENVIRONMENT_SHADER}

fn hash(value: u32) -> u32 {
  var x = value; x ^= x >> 16u; x *= 0x7feb352du;
  x ^= x >> 15u; x *= 0x846ca68bu; return x ^ (x >> 16u);
}
fn random(pixel: u32, sampleIndex: u32, bounce: u32, dimension: u32) -> f32 {
  let stream=pixel;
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
  let distance=select(far,near,near>0.0);
  if (distance>0.0 && (distance<previous.distance || (distance==previous.distance && i<previous.triangle && previous.triangle!=0xffffffffu))) {
    return Hit(distance,i,vec2<f32>(0));
  }
  return previous;
}
fn intersectTriangle(i: u32, origin: vec3<f32>, direction: vec3<f32>, previous: Hit) -> Hit {
    if (triangles[i].a.normal.w>=2.0) { return intersectBall(i,origin,direction,previous); }
    var hit = previous;
    let tri = worldTriangle(i); if(tri.a.position.w==0.0 || tri.b.position.w==0.0 || tri.c.position.w==0.0){return previous;} let edge1 = tri.b.position.xyz - tri.a.position.xyz;
    let edge2 = tri.c.position.xyz - tri.a.position.xyz;
    let p = cross(direction, edge2); let determinant = dot(edge1, p);
    if (determinant == 0.0) { return hit; }
    let inverse = 1.0 / determinant; let t = origin - tri.a.position.xyz;
    let u = dot(t, p) * inverse; if (u < 0.0 || u > 1.0) { return hit; }
    let q = cross(t, edge1); let v = dot(direction, q) * inverse;
    if (v < 0.0 || u + v > 1.0) { return hit; }
    let distance = dot(edge2, q) * inverse;
    if (distance > 0.0 && (distance < hit.distance || (distance == hit.distance && i < hit.triangle && hit.triangle != 0xffffffffu))) {
      hit = Hit(distance, i, vec2<f32>(u,v));
    }
    return hit;
}
fn intersectsBox(node: BvhNode, origin: vec3<f32>, direction: vec3<f32>, limit: f32) -> bool {
  var near = 0.0; var far = limit;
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
  while (index<(state.options.w>>2u)) {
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
${NATIVE_TINT_WGSL}
fn hitTint(primitive:u32,bary:vec3<f32>)->vec2<f32>{
 let base=arrayLength(&materials)-state.size.z*3u+primitive*3u;
 return materials[base].xy*bary.x+materials[base+1u].xy*bary.y+materials[base+2u].xy*bary.z;
}
fn surfaceAt(hit: Hit, origin: vec3<f32>, direction: vec3<f32>) -> Surface {
  if (triangles[hit.triangle].a.normal.w>=2.0) {
    let ball=triangles[hit.triangle].a;
    let position=origin+direction*hit.distance;
    let geometric=normalize(position-ball.position.xyz);
    let front=dot(geometric,direction)<0.0;
    return Surface(position,select(-geometric,geometric,front),geometric,
      select(nativeTint(ball.color.xyz,hitTint(hit.triangle,vec3<f32>(1,0,0))),materials[select(0u,attributes[hit.triangle].w*3u,attributes[hit.triangle].w!=0xffffffffu)].xyz,attributes[hit.triangle].w!=0xffffffffu),front,u32(ball.normal.w)&1u);
  }
  let tri = worldTriangle(hit.triangle); let bary = vec3<f32>(1.0-hit.barycentric.x-hit.barycentric.y, hit.barycentric);
  let geometric = normalize(cross(tri.b.position.xyz-tri.a.position.xyz, tri.c.position.xyz-tri.a.position.xyz));
  var normal = tri.a.normal.xyz*bary.x + tri.b.normal.xyz*bary.y + tri.c.normal.xyz*bary.z;
  if (dot(normal,normal) < 1e-12) { normal=geometric; } else { normal=normalize(normal); }
  let front = dot(geometric,direction) < 0.0;
  if (dot(normal,geometric) < 0.0) { normal = -normal; }
  if (!front) { normal = -normal; }
  var color = tri.a.color.xyz*bary.x + tri.b.color.xyz*bary.y + tri.c.color.xyz*bary.z;
  let id=attributes[hit.triangle].w;if(id!=0xffffffffu){color=materials[id*3u].xyz;}else{color=nativeTint(color,hitTint(hit.triangle,bary));}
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
// Ideal diffuse/mirror mixture. No extra continuation ray is required.
struct ReflectionWeights { mirror: vec3<f32>, diffuse: vec3<f32> }
fn reflectionWeights(albedo: vec3<f32>, reflectivity: f32, metallicity: f32, cosine: f32) -> ReflectionWeights {
  let f0=mix(vec3<f32>(reflectivity),albedo,metallicity);
  let f=select(f0+(vec3<f32>(1)-f0)*pow(1.0-clamp(cosine,0.0,1.0),5.0),f0,SUPPRESS_FRESNEL);
  return ReflectionWeights(f,(1.0-metallicity)*(vec3<f32>(1)-f)*albedo);
}
fn mirrorDirection(surface:Surface,incoming:vec3<f32>)->vec3<f32>{
 var direction=normalize(reflect(incoming,surface.normal));let side=select(-1.0,1.0,surface.frontFacing);
 if(dot(direction,surface.geometricNormal)*side<=0.0){direction=normalize(reflect(incoming,surface.geometricNormal));}return direction;
}
fn surfaceWeights(surface:Surface,primitive:u32,incoming:vec3<f32>)->ReflectionWeights{
 let material=attributes[primitive].w;
 if(material==0xffffffffu){return ReflectionWeights(vec3<f32>(0),surface.albedo);}
 if(materials[material*3u+2u].y>0.0){
  let f=glassF(surface,incoming,materials[material*3u+2u].z);
  return ReflectionWeights(vec3<f32>(f),(1.0-f)*(1.0-materials[material*3u+2u].y)*surface.albedo);
 }
 return reflectionWeights(surface.albedo,materials[material*3u].w,materials[material*3u+1u].w,abs(dot(surface.normal,incoming)));
}
fn sampleMixture(surface: Surface, incoming: vec3<f32>, weights: ReflectionWeights, u: f32, v: f32, choice: f32) -> Scatter {
  let f=max(weights.mirror.x,max(weights.mirror.y,weights.mirror.z));
  let d=max(weights.diffuse.x,max(weights.diffuse.y,weights.diffuse.z));
  var q=0.0;
  if(f>0.0){q=1.0;if(d>0.0){q=clamp(f/(f+d),1e-6,1.0-1e-6);}}
  if(q>0.0 && choice<q){
    let direction=mirrorDirection(surface,incoming);
    return Scatter(direction,weights.mirror/q,q,1u);
  }
  let diffuse=sampleDiffuse(surface,u,v);
  return Scatter(diffuse.direction,weights.diffuse/(1.0-q),diffuse.pdf*(1.0-q),0u);
}
${GLOSS_SHADER}
${DIELECTRIC_SHADER}
// Same sphere intersection for ordinary visibility and connection validation.
fn emitterSphere(origin:vec3<f32>,direction:vec3<f32>,center:vec3<f32>,radius:f32,power:vec3<f32>,limit:f32)->vec4<f32>{
 if(radius<=EPSILON){return vec4<f32>(0,0,0,limit);}
 let delta=center-origin;let along=dot(delta,direction);let perpendicular=cross(delta,direction);
 let discriminant=radius*radius-dot(perpendicular,perpendicular);if(discriminant<0.0){return vec4<f32>(0,0,0,limit);}
 let root=sqrt(discriminant);var distance=along-root;if(distance<=EPSILON){distance=along+root;}
 if(distance<=EPSILON || distance>=limit){return vec4<f32>(0,0,0,limit);}
 let outward=dot(origin+direction*distance-center,direction)<0.0;
 return vec4<f32>(select(vec3<f32>(0),power/(PI*radius*radius),outward),distance);
}
struct EmitterInfo { value:vec4<f32>, index:u32 }
fn emitterInfo(origin:vec3<f32>,direction:vec3<f32>,limit:f32,excluded:u32)->EmitterInfo{
 var result=EmitterInfo(vec4<f32>(0,0,0,limit),0xffffffffu);
 for(var i=0u;i<u32(state.environment.w);i++){
  if(i==excluded){continue;}
  let hit=emitterSphere(origin,direction,state.lights[i].xyz,state.lights[i].w,max(state.powers[i].xyz,vec3<f32>(0)),result.value.w);
  if(hit.w<result.value.w){result=EmitterInfo(hit,i);}
 }return result;
}
fn emitterHit(origin:vec3<f32>,direction:vec3<f32>,limit:f32,excluded:u32)->vec4<f32>{return emitterInfo(origin,direction,limit,excluded).value;}
struct LightSample { direction: vec3<f32>, distance: f32, radianceOverPdf: vec3<f32> }
fn sampleLight(position: vec3<f32>, light: vec4<f32>, power: vec3<f32>, u: f32, v: f32) -> LightSample {
  let delta=light.xyz-position; let distanceSquared=dot(delta,delta);
  let distance=sqrt(distanceSquared); let radius=light.w;
  if (distance<=radius+EPSILON) {
    // Outward-only emitter: no direct illumination on/inside its surface.
    return LightSample(vec3<f32>(0,1,0),0.0,vec3<f32>(0));
  }
  let axis=delta/distance;
  if (radius<=EPSILON) { return LightSample(axis,distance,power/distanceSquared); }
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
  let weight=2.0*power/(distanceSquared*(1.0+cosMax));
  return LightSample(direction,targetDistance,weight);
}
fn lightVisible(surface:Surface,light:LightSample,index:u32)->bool{
 let origin=offsetOrigin(surface,light.direction);let limit=light.distance-2.0*EPSILON;
 return state.options.y==0u || (!occluded(origin,light.direction,limit) && emitterHit(origin,light.direction,limit,index).w>=limit);
}
fn directLighting(surface:Surface,pixel:u32,sampleIndex:u32,bounce:u32,throughput:vec3<f32>,diffuse:vec3<f32>,primitive:u32,incoming:vec3<f32>)->vec3<f32>{
 var radiance=vec3<f32>(0);for(var i=0u;i<u32(state.environment.w);i++){
 let light=sampleLight(surface.position,state.lights[i],max(state.powers[i].xyz,vec3<f32>(0)),random(pixel,sampleIndex,bounce,5u+2u*i),random(pixel,sampleIndex,bounce,6u+2u*i));
 let cosine=max(0.0,dot(surface.normal,light.direction));if(cosine<=0.0 || light.distance<=2.0*EPSILON){continue;}
 if(lightVisible(surface,light,i)){radiance+=throughput*(diffuse/PI+glossyBrdf(surface,primitive,incoming,light.direction))*light.radianceOverPdf*cosine;}
 }return radiance;
}
fn cachedLighting(surface:Surface,triangle:u32,view:vec3<f32>,pixel:u32,bounce:u32)->vec4<f32>{
 let header=normalMaps[triangle];let start=u32(header.x);let count=u32(header.y);
 if(count==0u){return vec4<f32>(0);}
 var denominator=0.0;var area=0.0;
 for(var b=0u;b<count;b++){let bin=normalMaps[start+2u*b];area+=bin.w;denominator+=bin.w*max(dot(bin.xyz,view),0.0);}
 if(denominator<=1e-6*area){return vec4<f32>(0);}
 var radiance=vec3<f32>(0);
 for(var j=0u;j<u32(state.environment.w);j++){
  let light=sampleLight(surface.position,state.lights[j],max(state.powers[j].xyz,vec3<f32>(0)),random(pixel,state.size.w,bounce,5u+2u*j),random(pixel,state.size.w,bounce,6u+2u*j));
  if(light.distance<=2.0*EPSILON){continue;}
  var numerator=vec3<f32>(0);
  for(var b=0u;b<count;b++){let bin=normalMaps[start+2u*b];let color=normalMaps[start+2u*b+1u].xyz;numerator+=color*max(dot(bin.xyz,view),0.0)*max(dot(bin.xyz,light.direction),0.0);}
  if(any(numerator>vec3<f32>(0)) && lightVisible(surface,light,j)){radiance+=numerator/(PI*denominator)*light.radianceOverPdf;}
 }
 return vec4<f32>(radiance,1);
}
${REFLECTION_TARGET_SHADER}
${PHOTON_SHADER}
fn trace(originIn:vec3<f32>,directionIn:vec3<f32>,farLimit:f32,pixel:u32)->vec3<f32>{
 var idealChain=true;var photonSecond=false;var photonCovered=true;var origin=originIn;var direction=directionIn;var limit=farLimit;var throughput=vec3<f32>(1);var radiance=vec3<f32>(0);var emitterVisible=true;var lastDiffuse=false;var seenDiffuse=false;var mirrorDepth=0u;var lastMirror=0xffffffffu;var replacementReceiver=vec3<f32>(0);
 for(var bounce=0u;bounce<state.options.x;bounce++){
  let hit=closest(origin,direction,limit);
  let source=emitterInfo(origin,direction,hit.distance,0xffffffffu);let emitter=source.value;
  if(emitter.w<hit.distance){if(emitterVisible && (!ISOLATE_INDIRECT || seenDiffuse) && !(idealChain && suppressReflectedLight(seenDiffuse,mirrorDepth,lastMirror,source.index,replacementReceiver)) && !photonSuppressed(seenDiffuse,photonSecond,photonCovered,mirrorDepth)){radiance+=throughput*emitter.xyz;}break;}
  if(hit.triangle==0xffffffffu){if(!ISOLATE_INDIRECT || seenDiffuse){radiance+=throughput*environmentRadiance(direction);}break;}
  let surface=surfaceAt(hit,origin,direction);let material=attributes[hit.triangle].w;
  let weights=surfaceWeights(surface,hit.triangle,direction);
  if(PHOTON_MAPPING && !seenDiffuse){radiance+=throughput*photonLighting(surface,weights.diffuse,bounce);}
  if(TARGET_CANDIDATES>0u){radiance+=throughput*targetedLighting(surface,weights.diffuse,pixel,bounce);}
  if(NORMAL_MAPS && ${!environmentMap} && lastDiffuse){let cached=cachedLighting(surface,hit.triangle,-direction,pixel,bounce);if(cached.w>0.0){radiance+=throughput*cached.xyz;break;}}
  if(material!=0xffffffffu && (!ISOLATE_INDIRECT || seenDiffuse)){radiance+=throughput*materials[material*3u+1u].xyz;}
  if((!ISOLATE_INDIRECT || seenDiffuse) && (any(weights.diffuse>vec3<f32>(0)) || roughAlpha(hit.triangle)>0.0)){radiance+=directLighting(surface,pixel,state.size.w,bounce,throughput,weights.diffuse,hit.triangle,direction);}
  var scatter=sampleDiffuse(surface,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u));
  if(material!=0xffffffffu){scatter=sampleSurface(surface,hit.triangle,direction,weights,random(pixel,state.size.w,bounce,2u),random(pixel,state.size.w,bounce,3u),random(pixel,state.size.w,bounce,4u));}
  throughput*=scatter.weight;
  if(all(throughput==vec3<f32>(0))){break;}
  if(PHOTON_MAPPING){if(scatter.event==0u){photonSecond=seenDiffuse;photonCovered=true;}else if(seenDiffuse){photonCovered=photonCovered && photonSupportedMirror(hit.triangle);}}
  // Target connections never cross glass, including its Fresnel reflection/TIR.
  // Preserve ordinary emission for the whole specular segment until diffuse reset.
  if(scatter.event==2u || scatter.event==3u || (material!=0xffffffffu && materials[material*3u+2u].y>0.0)){idealChain=false;}
  if(scatter.event==0u){idealChain=true;mirrorDepth=0u;replacementReceiver=surface.position;}else if(seenDiffuse && scatter.event!=3u){mirrorDepth++;lastMirror=hit.triangle;}
  emitterVisible=scatter.event==1u || scatter.event==3u;lastDiffuse=scatter.event==0u;seenDiffuse=seenDiffuse || lastDiffuse;
  direction=scatter.direction;origin=offsetOrigin(surface,direction);limit=1e20;
 }return radiance;
}
struct CameraRay { origin: vec3<f32>, direction: vec3<f32>, limit: f32 }
fn cameraRay(id: vec2<u32>, pixel: u32, sampleIndex: u32) -> CameraRay {
  var jitter=vec2<f32>(random(pixel,sampleIndex,0u,0u),random(pixel,sampleIndex,0u,1u));

  let uv=(vec2<f32>(id)+jitter)/vec2<f32>(state.size.xy);
  let ndc=vec2<f32>(2.0*uv.x-1.0,1.0-2.0*uv.y);
  let nearH=state.inverseViewProjection*vec4<f32>(ndc,-1,1);
  let farH=state.inverseViewProjection*vec4<f32>(ndc,1,1);
  let nearPoint=nearH.xyz/nearH.w; let farPoint=farH.xyz/farH.w;
  let delta=farPoint-nearPoint;
  return CameraRay(nearPoint,normalize(delta),length(delta));
}
@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x>=state.size.x || id.y>=state.size.y) { return; }
  let pixel=id.y*state.size.x+id.x;
  let ray=cameraRay(id.xy,pixel,state.size.w);
  let radiance=trace(ray.origin,ray.direction,ray.limit,pixel);
  accumulation[pixel]=select(vec4<f32>(0),accumulation[pixel],state.size.w>0u)+vec4<f32>(radiance,1);

}

@group(0) @binding(8) var outputImage:texture_storage_2d<rgba8unorm,write>;
@compute @workgroup_size(8,8) fn display(@builtin(global_invocation_id) id:vec3<u32>){
 if(id.x>=state.size.x || id.y>=state.size.y){return;}
 let sum=accumulation[id.y*state.size.x+id.x];let linear=max(sum.xyz/max(sum.w,1.0),vec3<f32>(0))*state.lightColor.w;
 let mapped=vec3<f32>(1)-exp(-linear);let srgb=select(1.055*pow(mapped,vec3<f32>(1.0/2.4))-.055,12.92*mapped,mapped<=vec3<f32>(.0031308));textureStore(outputImage,vec2<i32>(id.xy),vec4<f32>(srgb,1));
}
`;
}
export const TRACE_SHADER = createTraceShader();
