// Image-sample events, not per-candidate counts. Default view removes instrumentation.
override MIRROR_VIEW:u32=0u;
override MIRROR_SOURCE:u32=0u;
fn mirrorDiagnosticOutput(radiance:vec3<f32>, ordinary:vec3<f32>, targeted:vec3<f32>,
    ordinaryHit:bool, targetedHit:bool) -> vec3<f32> {
  if(MIRROR_VIEW==0u) { return radiance; }
  let useOrdinary=MIRROR_SOURCE!=2u;
  let useTargeted=MIRROR_SOURCE!=1u;
  let frequency=vec3<f32>(f32(ordinaryHit && useOrdinary),f32(targetedHit && useTargeted),0);
  if(MIRROR_VIEW==1u) { return frequency; }
  if(MIRROR_VIEW==2u) { return 0.25*radiance+0.75*frequency; }
  return select(vec3<f32>(0),ordinary,useOrdinary)+select(vec3<f32>(0),targeted,useTargeted);
}
