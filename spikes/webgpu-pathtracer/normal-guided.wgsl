// Biased, bounded proposals. Actual surfaces validate every proposed path.
override GUIDED_BUDGET:u32=0u;
struct GuidedResult { radiance:vec3<f32>, attempts:u32, visible:u32 }
struct GuidedCandidate { direction:vec3<f32>, weight:vec3<f32>, cosine:f32, score:f32 }
fn guidedScore(area:f32, distance:f32, maximum:f32, balance:f32) -> f32 {
  let proximity=1.0/(1.0+distance/sqrt(maximum/PI));
  return mix(proximity,area/maximum,balance);
}
fn guidedKeep(previous:array<GuidedCandidate,8>, candidate:GuidedCandidate) -> array<GuidedCandidate,8> {
  var best=previous;
  let capacity=min(max(GUIDED_BUDGET,2u),8u);
  for(var slot=0u;slot<capacity;slot++) {
    if(candidate.score>best[slot].score) {
      for(var shift=capacity-1u;shift>slot;shift--) { best[shift]=best[shift-1u]; }
      best[slot]=candidate; break;
    }
  }
  return best;
}
fn normalGuidedAtHit(triangle:u32, seed:Surface, receiver:Surface, receiverThroughput:vec3<f32>,
    pixel:u32, imageSample:u32, bounce:u32) -> GuidedResult {
  var result=GuidedResult(vec3<f32>(0),0u,0u);
  if(GUIDED_BUDGET==0u || bounce+1u>=state.options.x || state.lightPosition.w<=EPSILON ||
     triangle>=normalConfig.counts.z || receiver.material!=0u || seed.material!=1u) { return result; }
  // Unlike diffuse averaging, proposal discovery has no far-field/angle restriction.
  let cluster=normalCache[normalConfig.offsets.y+triangle/4u][triangle%4u];
  if(cluster>=normalConfig.counts.y) { return result; }
  let entries=normalEntryCount(cluster);
  var maximum=0.0;
  for(var entry=0u;entry<entries;entry++) { maximum=max(maximum,normalCell(cluster,entry).area); }
  if(maximum<=0.0) { return result; }
  let empty=GuidedCandidate(vec3<f32>(0),vec3<f32>(0),0.0,-1.0);
  var best=array<GuidedCandidate,8>(empty,empty,empty,empty,empty,empty,empty,empty);
  for(var entry=0u;entry<entries;entry++) {
    let cell=normalCell(cluster,entry);
    if(cell.area<=0.0) { continue; }
    let moment=2.0*cell.rgb/cell.area-vec3<f32>(1);
    var n=normalConfig.directions[cell.bin].xyz;
    if(dot(moment,moment)>1e-12) { n=normalize(moment); }
    let dx=dot(receiver.position-seed.position,n);
    let dl=dot(state.lightPosition.xyz-seed.position,n);
    // Choose only the receiver-facing antipodal bin. Both surfaces are two-sided.
    if(dx<=EPSILON || dl<=EPSILON) { continue; }
    let virtualReceiver=receiver.position-2.0*dx*n;
    // Sampling here is equivalent to sampling the reflected spherical emitter.
    let light=sampleLight(virtualReceiver,
      random(pixel,imageSample,bounce,32u+cell.bin*2u),
      random(pixel,imageSample,bounce,33u+cell.bin*2u));
    if(light.distance<=2.0*EPSILON) { continue; }
    let direction=normalize(reflect(light.direction,n));
    let denom=dot(direction,n);
    if(denom>=-1e-6) { continue; }
    let distance= -dx/denom;
    if(distance<=EPSILON || distance>=light.distance) { continue; }
    let proposed=receiver.position+direction*distance;
    if(dot(proposed-seed.position,proposed-seed.position)>cell.area/PI) { continue; }
    let cosine=max(dot(receiver.normal,direction),0.0);
    if(cosine<=0.0) { continue; }
    let score=guidedScore(cell.area,length(proposed-seed.position),maximum,bitcast<f32>(normalConfig.more.z));
    best=guidedKeep(best,GuidedCandidate(direction,light.radianceOverPdf,cosine,score));
  }
  for(var candidate=0u;candidate<min(GUIDED_BUDGET,8u);candidate++) {
    let proposal=best[candidate];
    if(proposal.score<0.0) { break; }
    let direction=proposal.direction;
    // Failed validation consumes the budget too. Never retry until success.
    result.attempts++;
    let origin=offsetOrigin(receiver,direction);
    let hit=closest(origin,direction,1e20);
    if(hit.triangle==0xffffffffu) { continue; }
    let actual=surfaceAt(hit,origin,direction);
    if(actual.material!=1u) { continue; }
    let reflected=normalize(reflect(direction,actual.geometricNormal));
    let reflectedOrigin=offsetOrigin(actual,reflected);
    let emitter=reflectedEmitter(reflectedOrigin,reflected,1e20);
    if(emitter.w<=0.0 || all(emitter.xyz<=vec3<f32>(0))) { continue; }
    if(occluded(reflectedOrigin,reflected,emitter.w-EPSILON)) { continue; }
    result.visible++;
    // This reuses virtual-emitter solid angle but omits seed/bin selection density.
    // Accepted bias, including overlap with ordinary mirror-emitter paths.
    result.radiance+=receiverThroughput*receiver.albedo/PI*proposal.cosine*actual.albedo*proposal.weight;
  }
  if(result.attempts>0u) { result.radiance/=f32(result.attempts); }
  return result;
}
