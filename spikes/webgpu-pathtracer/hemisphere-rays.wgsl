// Deterministic quadrature visibility: one workgroup per receiver, no atlas.
var<workgroup> hemiRaySums:array<vec3<f32>,64>;
@compute @workgroup_size(64)
fn traceHemiRays(@builtin(workgroup_id) group:vec3<u32>,@builtin(local_invocation_index) lane:u32){
 if(group.x>=hemiParameters.batch.y){return;}
 let index=hemiParameters.batch.x+group.x;let hit=hemiReceivers[index];
 let valid=hit.position.w>0.0&&u32(hit.normal.w)+1u<state.options.x;
 var value=vec3<f32>(0);
 if(valid){
  let basis=hemiPyramidBasis(hit.normal.xyz);
  let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0)*4.0*EPSILON;
  let size=hemiParameters.batch.z;
  for(var i=lane;i<size*size;i+=64u){
   let sample=hemiPyramidGrid.samples[i];let direction=basis*sample.xyz;
   let found=hemiRayClosest(origin,direction);var cell=vec4<f32>(ENVIRONMENT,1);
   if(found.index!=0xffffffffu){cell=hemiRayColor(index,found.index);}
   value+=cell.rgb*sample.w;
   if(hemiParameters.extra.z!=0u&&cell.a<0.0){
    let sameSide=(dot(hit.geometric.xyz,direction)>=0.0)==(dot(hit.geometric.xyz,hit.normal.xyz)>=0.0);
    var reflected=vec3<f32>(0);
    if(sameSide){reflected=hemiRaySecondary(hit,direction,origin,found);}else{reflected=hemiSecondary(hit,direction);}
    value+=reflected*sample.w;
   }
  }
 }
 hemiRaySums[lane]=value;workgroupBarrier();
 for(var stride=32u;stride>0u;stride>>=1u){
  if(lane<stride){hemiRaySums[lane]+=hemiRaySums[lane+stride];}
  workgroupBarrier();
 }
 if(lane==0u){
  value=hemiRaySums[0];
  photonViews[state.size.x*state.size.y+index]=vec4<f32>(0);
  if(valid){
   // HEMI_RAY_FINALIZE
  }
  photonViews[index]=vec4<f32>(value,select(0.0,hit.normal.w+1.0,hit.position.w>0.0));
 }
}
