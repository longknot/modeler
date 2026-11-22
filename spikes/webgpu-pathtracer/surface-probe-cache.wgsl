@group(2) @binding(0) var<storage,read_write> probeCache:array<vec4<f32>>;
fn probeIrradiance(surface:Surface)->vec4<f32> {
  let count=u32(probeCache[0].w); if(count==0u){return vec4<f32>(0);}
  let radius=probeCache[1].x;let dims=vec3<i32>(probeCache[1].yzw);
  let cellSize=probeCache[3].x;
  let cell=vec3<i32>(floor((surface.position-probeCache[0].xyz)/cellSize));
  let grid=u32(probeCache[2].x);let indices=u32(probeCache[2].y);
  var sum=vec3<f32>(0);var total=0.0;
  for(var z=-1;z<=1;z++){for(var y=-1;y<=1;y++){for(var x=-1;x<=1;x++){
    let q=cell+vec3<i32>(x,y,z);if(any(q<vec3<i32>(0))||any(q>=dims)){continue;}
    let slot=u32(q.x+dims.x*(q.y+dims.y*q.z));let list=probeCache[grid+slot];
    for(var i=0u;i<u32(list.y);i++){
      let item=u32(list.x)+i;let id=u32(probeCache[indices+item/4u][item%4u]);
      let at=4u+id*4u;let data=probeCache[at+2u];if(data.w==0.0){continue;}
      let delta=probeCache[at].xyz-surface.position;let distance=length(delta);
      let normal=clamp(dot(probeCache[at+1u].xyz,surface.normal),0.0,1.0);
      if(distance>=radius||normal<0.95||abs(dot(delta,surface.normal))>max(4.0*EPSILON,0.1*distance)){continue;}
      let weight=pow(1.0-distance/radius,2.0)*pow(normal,32.0);
      sum+=data.xyz*weight;total+=weight;
    }
  }}}
  if(total<=1e-20){return vec4<f32>(0);}
  return vec4<f32>(sum/total,1);
}
