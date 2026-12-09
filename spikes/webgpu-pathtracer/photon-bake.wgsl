override MESH_PHOTONS:bool=false;
// Private bake ABI: header(total launches,target count,chunk start,chunk count),
// targets(index,selection PDF,CDF,pad), then three vec4s per deterministic slot.
@group(2) @binding(0) var<storage,read_write> photonBake:array<vec4<f32>>;
fn choosePhotonTarget(selection:f32,targetCount:u32)->u32{
  var chosen=targetCount-1u;
  if(MESH_PHOTONS){
    var low=0u;var high=targetCount;
    while(low<high){let middle=low+(high-low)/2u;if(selection<photonBake[1u+middle].z){high=middle;}else{low=middle+1u;}}
    chosen=min(low,targetCount-1u);
  }else{for(var j=0u;j<targetCount;j++){if(selection<photonBake[1u+j].z){chosen=j;break;}}}
  return chosen;
}
@compute @workgroup_size(64) fn bakePhotons(@builtin(global_invocation_id) id:vec3<u32>) {
  let header=photonBake[0];let targetCount=u32(header.y);
  if(id.x>=u32(header.w) || targetCount==0u) {return;}
  let index=u32(header.z)+id.x;let output=1u+targetCount+id.x*3u;
  photonBake[output+1u]=vec4<f32>(0);
  let selection=(f32(index)+random(index,0u,11u,0u))/header.x;
  let chosen=choosePhotonTarget(selection,targetCount);
  let chosenTarget=photonBake[1u+chosen];let triangle=u32(chosenTarget.x);let proposal=triangles[triangle];
  var origin=state.lightPosition.xyz;var cosine=1.0;
  let radius=state.lightPosition.w;
  var emitterNormal=vec3<f32>(0);
  if(radius>EPSILON){
    let y=1.0-2.0*random(index,0u,11u,1u);let phi=2.0*PI*random(index,0u,11u,2u);
    let r=sqrt(max(0.0,1.0-y*y));emitterNormal=vec3<f32>(r*cos(phi),y,r*sin(phi));
    origin+=radius*emitterNormal;
  }
  var direction:vec3<f32>;var inversePdf=0.0;
  if(proposal.a.normal.w==1.0){
    let a=proposal.a.position.xyz;let b=proposal.b.position.xyz;let c=proposal.c.position.xyz;
    let g=cross(b-a,c-a);let area=0.5*length(g);if(area<=1e-15){return;}
    let root=sqrt(random(index,0u,11u,3u));let v=random(index,0u,11u,4u);
    let point=(1.0-root)*a+root*(1.0-v)*b+root*v*c;
    let delta=point-origin;let d2=dot(delta,delta);if(d2<=EPSILON*EPSILON){return;}
    direction=delta/sqrt(d2);
    inversePdf=area*abs(dot(normalize(g),-direction))/d2;
  }else{
    let ball=proposal.a.position;
    let delta=ball.xyz-origin;let d2=dot(delta,delta);let axis=delta/sqrt(d2);
    let sin2=ball.w*ball.w/d2;let cosMax=sqrt(max(0.0,1.0-sin2));
    let oneMinusCosMax=sin2/(1.0+cosMax);let omega=2.0*PI*oneMinusCosMax;
    let oneMinusCos=random(index,0u,11u,3u)*oneMinusCosMax;
    let cosTheta=1.0-oneMinusCos;let sine=sqrt(oneMinusCos*(2.0-oneMinusCos));
    let phi=2.0*PI*random(index,0u,11u,4u);
    let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(axis.y)>0.9);
    let tangent=normalize(cross(helper,axis));let bitangent=cross(axis,tangent);
    direction=normalize(axis*cosTheta+(tangent*cos(phi)+bitangent*sin(phi))*sine);
    inversePdf=omega;
  }
  if(radius>EPSILON){cosine=4.0*max(0.0,dot(emitterNormal,direction));}
  if(cosine<=0.0){return;}
  let first=closest(origin,direction,1e20);
  // Selected-target rejection partitions overlapping cones without duplicate deposits.
  if(first.triangle!=triangle){return;}
  var mirror=surfaceAt(first,origin,direction);var incoming=direction;
  var flux=state.lightColor.xyz*(cosine*inversePdf/(chosenTarget.y*header.x));
  for(var depth=1u;depth<=select(1u,4u,MESH_PHOTONS);depth++){
    flux*=mirror.albedo;
    let reflected=normalize(reflect(incoming,mirror.geometricNormal));
    let reflectedOrigin=offsetOrigin(mirror,reflected);
    let hit=closest(reflectedOrigin,reflected,1e20);
    if(reflectedEmitter(reflectedOrigin,reflected,hit.distance).w>0.0 || hit.triangle==0xffffffffu){return;}
    let receiver=surfaceAt(hit,reflectedOrigin,reflected);
    if(receiver.material==0u){
      photonBake[output]=vec4<f32>(receiver.position,select(0.0,f32(depth),MESH_PHOTONS));
      photonBake[output+1u]=vec4<f32>(receiver.normal,1);
      photonBake[output+2u]=vec4<f32>(flux,0);return;
    }
    mirror=receiver;incoming=reflected;
  }
}
