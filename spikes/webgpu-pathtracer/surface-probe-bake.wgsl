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

      for(var sample=0u;sample<64u;sample++){
        let uv=(vec2<f32>(f32(sample%8u),f32(sample/8u))+0.5)/8.0;
        let connection=planarLightSample(origin,normal,plane,probeCache[m+1u],uv,state.options.y!=0u);
        if(!connection.valid){continue;}let direction=connection.direction;
        let local=transpose(basis)*direction;
        let pixel=clamp(vec2<u32>((clamp(local.xy,vec2<f32>(-1),vec2<f32>(1))+1.0)*8.0),vec2<u32>(0),vec2<u32>(15));
        let cell=pixel.y*16u+pixel.x;
        probeDisk[cell]+=vec4<f32>(connection.contribution/(64.0*cellWeight),0);
      }
    }
  }
  // Integrate all cells: explicit source deposits in grazing boundary cells retain energy.
  var irradiance=vec3<f32>(0);
  for(var cell=0u;cell<256u;cell++){irradiance+=probeDisk[cell].rgb*cellWeight;}
  probeCache[at+2u]=vec4<f32>(irradiance,1);
}
