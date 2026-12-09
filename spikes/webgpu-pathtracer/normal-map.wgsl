// Experimental terminal diffuse summaries: runtime-lit materials or baked radiance.
// Ray direction sampling and PDFs remain shared with the reference tracer.
override NORMAL_ANGLE: f32 = 0.8;
struct NormalConfig {
  counts:vec4<u32>, // grid size, clusters, source primitive count, side-entry count
  offsets:vec4<u32>, // bounds, primitive lookup, cells, ranges (vec4 units)
  more:vec4<u32>, // side entries, side lighting, baked light samples, storage(low8) + material(bit8)
  directions:array<vec4<f32>,128>, // xyz: normals; replacement-only w lanes: up to8 plane records/count
}
struct NormalDispatch { span:vec4<u32>, unused0:vec4<u32>, unused1:vec4<u32> }
@group(2) @binding(0) var<storage,read_write> normalCache:array<vec4<u32>>;
@group(2) @binding(1) var<uniform> normalConfig:NormalConfig;
@group(2) @binding(2) var<uniform> normalDispatch:NormalDispatch;
fn normalWord(word:u32) -> u32 { return normalCache[word/4u][word%4u]; }
fn normalMapCluster(triangle:u32, origin:vec3<f32>) -> u32 {
  if(triangle>=normalConfig.counts.z) { return 0xffffffffu; }
  let packed=normalCache[normalConfig.offsets.y+triangle/4u];
  let cluster=packed[triangle%4u];
  if(cluster>=normalConfig.counts.y) { return 0xffffffffu; }
  let lower=bitcast<vec4<f32>>(normalCache[normalConfig.offsets.x+cluster*2u]).xyz;
  let upper=bitcast<vec4<f32>>(normalCache[normalConfig.offsets.x+cluster*2u+1u]).xyz;
  if(all(origin>=lower-vec3<f32>(EPSILON)) && all(origin<=upper+vec3<f32>(EPSILON))) { return 0xffffffffu; }
  let distance=length((lower+upper)*0.5-origin);
  if(distance<=EPSILON || length(upper-lower)/distance>NORMAL_ANGLE) { return 0xffffffffu; }
  return cluster;
}
fn decodeGuidedNormal(packed:u32) -> vec3<f32> {
  if((packed&0xffffffu)==0x800800u) { return vec3<f32>(0); }
  var x=f32(bitcast<i32>(packed<<20u)>>20u)/2047.0;
  var y=f32(bitcast<i32>(packed<<8u)>>20u)/2047.0;
  let z=1.0-abs(x)-abs(y);
  if(z<0.0) { let old=x; x=(1.0-abs(y))*select(-1.0,1.0,x>=0.0); y=(1.0-abs(old))*select(-1.0,1.0,y>=0.0); }
  return normalize(vec3<f32>(x,y,z));
}
struct NormalCell { rgb:vec3<f32>, area:f32, bin:u32 }
fn normalEntryCount(cluster:u32) -> u32 {
  if((normalConfig.more.w&255u)==0u) { return 2u*normalConfig.counts.x*normalConfig.counts.x; }
  return normalCache[normalConfig.offsets.z+cluster].y;
}
fn normalCell(cluster:u32, entry:u32) -> NormalCell {
  if((normalConfig.more.w&255u)==0u) {
    let bins=2u*normalConfig.counts.x*normalConfig.counts.x;
    let cell=bitcast<vec4<f32>>(normalCache[normalConfig.offsets.z+cluster*bins+entry]);
    return NormalCell(cell.xyz,cell.w,entry);
  }
  let descriptor=normalCache[normalConfig.offsets.z+cluster];
  if((normalConfig.more.w&255u)==1u) {
    let at=descriptor.x+entry*5u;
    return NormalCell(bitcast<vec3<f32>>(vec3<u32>(normalWord(at),normalWord(at+1u),normalWord(at+2u))),
      bitcast<f32>(normalWord(at+3u)),normalWord(at+4u));
  }
  let at=descriptor.x+entry*2u; let packed=normalWord(at);
  let q=vec3<f32>(f32(packed&255u),f32((packed>>8u)&255u),f32((packed>>16u)&255u))/255.0;
  let area=bitcast<f32>(normalWord(at+1u));
  if((normalConfig.more.w&512u)!=0u) {
    return NormalCell((decodeGuidedNormal(packed)*0.5+vec3<f32>(0.5))*area,area,packed>>24u);
  }
  return NormalCell(q*q*bitcast<f32>(descriptor.w)*area,area,packed>>24u);
}
fn normalMapGather(cluster:u32, direction:vec3<f32>, lightDirection:vec3<f32>, material:bool) -> vec4<f32> {
  var flux=vec3<f32>(0); var projected=0.0; var area=0.0;
  for(var entry=0u;entry<normalEntryCount(cluster);entry++) {
    let cell=normalCell(cluster,entry);
    let weight=max(dot(normalConfig.directions[cell.bin].xyz,-direction),0.0);
    let lit=select(1.0,max(dot(normalConfig.directions[cell.bin].xyz,lightDirection),0.0),material);
    flux+=cell.rgb*weight*lit; projected+=cell.area*weight; area+=cell.area;
  }
  if(projected<=1e-6*area || area<=0.0) { return vec4<f32>(0); }
  return vec4<f32>(flux/projected,1);
}
// Data-only lookup is retained for baked mode and isolated storage diagnostics.
fn normalMapRadiance(triangle:u32, origin:vec3<f32>, direction:vec3<f32>) -> vec4<f32> {
  let cluster=normalMapCluster(triangle,origin);
  if(cluster==0xffffffffu) { return vec4<f32>(0); }
  return normalMapGather(cluster,direction,vec3<f32>(0),false);
}
fn normalMapAtSurface(triangle:u32, surface:Surface, origin:vec3<f32>, direction:vec3<f32>,
    pixel:u32, imageSample:u32, bounce:u32) -> vec4<f32> {
  if((normalConfig.more.w&256u)==0u) { return normalMapRadiance(triangle,origin,direction); }
  let cluster=normalMapCluster(triangle,origin);
  if(cluster==0xffffffffu) { return vec4<f32>(0); }
  let light=sampleLight(surface.position,random(pixel,imageSample,bounce,4u),random(pixel,imageSample,bounce,5u));
  let material=normalMapGather(cluster,direction,light.direction,true);
  if(material.w==0.0) { return material; }
  if(light.distance<=2.0*EPSILON || all(material.xyz<=vec3<f32>(0))) { return vec4<f32>(0,0,0,1); }
  if(state.options.y!=0u && occluded(offsetOrigin(surface,light.direction),light.direction,light.distance-2.0*EPSILON)) {
    return vec4<f32>(0,0,0,1);
  }
  return vec4<f32>(material.xyz*light.radianceOverPdf/PI,1);
}
@compute @workgroup_size(64)
fn shadeNormalSources(@builtin(global_invocation_id) id:vec3<u32>) {
  let entry=normalDispatch.span.x+id.x;
  if(id.x>=normalDispatch.span.y || entry>=normalConfig.counts.w) { return; }
  let record=normalCache[normalConfig.more.x+entry];
  let entryMeta=record;
  let triangle=entryMeta.x; let side=entryMeta.y;
  let tri=triangles[triangle];
  let geometric=normalize(cross(tri.b.position.xyz-tri.a.position.xyz,tri.c.position.xyz-tri.a.position.xyz));
  let sourceDirection=select(-geometric,geometric,side>0u);
  var total=vec3<f32>(0);
  for(var positionIndex=0u;positionIndex<4u;positionIndex++) {
    var bary=vec3<f32>(1.0/3.0);
    if(positionIndex>0u) { bary=vec3<f32>(0.2); bary[positionIndex-1u]=0.6; }
    let position=tri.a.position.xyz*bary.x+tri.b.position.xyz*bary.y+tri.c.position.xyz*bary.z;
    let surface=surfaceAt(Hit(0.0,triangle,bary.yz),position,sourceDirection);
    for(var sampleIndex=0u;sampleIndex<normalConfig.more.z;sampleIndex++) {
      total+=directLighting(surface,triangle*8u+positionIndex*2u+side,sampleIndex,1u,vec3<f32>(1));
    }
  }
  normalCache[normalConfig.more.y+entry]=bitcast<vec4<u32>>(vec4<f32>(total/f32(4u*normalConfig.more.z),0));
}
@compute @workgroup_size(64)
fn reduceNormalCells(@builtin(global_invocation_id) id:vec3<u32>) {
  let cell=normalDispatch.span.x+id.x;
  let cells=normalConfig.counts.y*2u*normalConfig.counts.x*normalConfig.counts.x;
  if(id.x>=normalDispatch.span.y || cell>=cells) { return; }
  let range=normalCache[normalConfig.offsets.w+cell];
  var flux=vec3<f32>(0);
  for(var i=0u;i<range.y;i++) {
    let entry=range.x+i;
    flux+=bitcast<vec4<f32>>(normalCache[normalConfig.more.y+entry]).xyz*bitcast<f32>(normalCache[normalConfig.more.x+entry].z);
  }
  let at=normalConfig.offsets.z+cell;
  normalCache[at]=vec4<u32>(bitcast<vec3<u32>>(flux),normalCache[at].w);
}
