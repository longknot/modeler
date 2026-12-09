// Isolated diagnostic: same lookup, varied queries, observable output, no BVH traversal.
@group(1) @binding(0) var<storage,read_write> normalProfileOutput:array<vec4<f32>>;
@compute @workgroup_size(64)
fn profileNormalLookups(@builtin(global_invocation_id) id:vec3<u32>) {
  if(id.x>=normalDispatch.span.x) { return; }
  var sum=vec3<f32>(0);
  for(var step=0u;step<8u;step++) {
    let query=select(id.x,id.x/32u,normalDispatch.span.z!=0u);
    let bits=hash(query^hash(step+normalDispatch.span.w));
    let cluster=bits%normalConfig.counts.y;
    let lower=normalCache[cluster*2u];
    let upper=normalCache[cluster*2u+1u];
    let lo=bitcast<vec4<f32>>(lower).xyz;let hi=bitcast<vec4<f32>>(upper).xyz;
    let direction=normalize(vec3<f32>(f32(hash(bits)&65535u)/32767.5-1.0,
      f32(hash(bits+1u)&65535u)/32767.5-1.0,f32(hash(bits+2u)&65535u)/32767.5-1.0));
    let origin=(lo+hi)*0.5+direction*(length(hi-lo)*8.0+1.0);
    sum+=normalMapRadiance(lower.w,origin,-direction).xyz;
  }
  normalProfileOutput[id.x]=vec4<f32>(sum,8);
}
