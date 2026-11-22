@group(1) @binding(0) var probeFaces:texture_2d_array<f32>;
@group(1) @binding(1) var<storage,read_write> probeDisk:array<vec4<f32>>;
fn probeBasis(n:vec3<f32>)->mat3x3<f32>{
  let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(n.y)>0.9);
  let t=normalize(cross(helper,n));return mat3x3<f32>(t,cross(n,t),n);
}
fn probeFaceSample(d:vec3<f32>)->vec3<f32>{
  var face=0;var xy=d.xy;var z=d.z;
  if(abs(d.x)>z && abs(d.x)>=abs(d.y)){
    if(d.x>0.0){face=1;xy=vec2<f32>(-d.z,d.y);z=d.x;}else{face=2;xy=vec2<f32>(d.z,d.y);z=-d.x;}
  }else if(abs(d.y)>z){
    if(d.y>0.0){face=3;xy=vec2<f32>(d.x,-d.z);z=d.y;}else{face=4;xy=vec2<f32>(d.x,d.z);z=-d.y;}
  }
  let uv=vec2<f32>(0.5)+vec2<f32>(0.5,-0.5)*xy/z;
  let pixel=clamp(vec2<i32>(floor(uv*16.0)),vec2<i32>(0),vec2<i32>(15));
  return textureLoad(probeFaces,pixel,face,0).rgb;
}
fn reflectPoint(p:vec3<f32>,q:vec3<f32>,n:vec3<f32>)->vec3<f32>{return p-2.0*n*dot(p-q,n);}
fn finiteMirror(origin:vec3<f32>,direction:vec3<f32>,first:u32,last:u32,limit:f32)->Hit{
  if(state.options.y!=0u){return closest(origin,direction,limit);}
  var hit=Hit(limit,0xffffffffu,vec2<f32>(0));
  for(var i=first;i<=last;i++){
    if(u32(triangles[i].a.normal.w)==1u){hit=intersectTriangle(i,origin,direction,hit);}
  }
  return hit;
}
@compute @workgroup_size(1) fn bakeProbe(){
  let id=state.size.w;let at=4u+id*4u;
  let position=probeCache[at].xyz;let normal=probeCache[at+1u].xyz;
  let origin=position+probeCache[at+3u].xyz*(4.0*EPSILON);
  let basis=probeBasis(normal);var activeCells=0u;
  for(var cell=0u;cell<256u;cell++){
    let xy=(vec2<f32>(f32(cell%16u),f32(cell/16u))+0.5)/8.0-1.0;
    var color=vec3<f32>(0);
    if(dot(xy,xy)<=1.0){color=probeFaceSample(vec3<f32>(xy,sqrt(max(0.0,1.0-dot(xy,xy)))));activeCells++;}
    probeDisk[cell]=vec4<f32>(color,0);
  }
  let cellWeight=PI/f32(activeCells);
  let mirrors=u32(probeCache[2].w);let mirrorOffset=u32(probeCache[2].z);
  if(state.lightPosition.w>EPSILON){
    for(var mirror=0u;mirror<mirrors;mirror++){
      let m=mirrorOffset+mirror*3u;let plane=probeCache[m];let n=probeCache[m+1u].xyz;
      let first=u32(plane.w);let last=u32(probeCache[m+1u].w);
      let reflected=reflectPoint(origin,plane.xyz,n);
      for(var sample=0u;sample<64u;sample++){
        let uv=(vec2<f32>(f32(sample%8u),f32(sample/8u))+0.5)/8.0;
        let light=sampleLight(reflected,uv.x,uv.y);
        let direction=reflect(light.direction,n);let cosine=dot(normal,direction);
        let denominator=dot(direction,n);
        if(cosine<=0.0||abs(denominator)<1e-8||light.distance<=2.0*EPSILON){continue;}
        let distance=dot(plane.xyz-origin,n)/denominator;
        if(distance<=EPSILON||distance>=light.distance-2.0*EPSILON){continue;}
        let hit=finiteMirror(origin,direction,first,last,distance+4.0*EPSILON);
        if(hit.triangle<first||hit.triangle>last||hit.triangle==0xffffffffu||abs(hit.distance-distance)>4.0*EPSILON){continue;}
        let surface=surfaceAt(hit,origin,direction);
        if(surface.material!=1u||abs(dot(surface.position-plane.xyz,n))>8.0*EPSILON){continue;}
        let outgoing=reflect(direction,n);
        if(state.options.y!=0u && occluded(offsetOrigin(surface,outgoing),outgoing,light.distance-distance-2.0*EPSILON)){continue;}
        let local=transpose(basis)*direction;
        let pixel=clamp(vec2<u32>((clamp(local.xy,vec2<f32>(-1),vec2<f32>(1))+1.0)*8.0),vec2<u32>(0),vec2<u32>(15));
        let cell=pixel.y*16u+pixel.x;
        probeDisk[cell]+=vec4<f32>(surface.albedo*light.radianceOverPdf*cosine/(64.0*cellWeight),0);
      }
    }
  }
  // Integrate all cells: explicit source deposits in grazing boundary cells retain energy.
  var irradiance=vec3<f32>(0);
  for(var cell=0u;cell<256u;cell++){irradiance+=probeDisk[cell].rgb*cellWeight;}
  probeCache[at+2u]=vec4<f32>(irradiance,1);
}
