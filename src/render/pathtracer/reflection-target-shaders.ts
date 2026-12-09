export const REFLECTION_TARGET_SHADER = `// Convex-sphere solver and Jacobian ported from the spike (SPEC0250).
override TARGET_CANDIDATES:u32=0u;
override SUPPRESS_UNTARGETED:bool=false;
override SUPPRESS_CHAINS:bool=false;
@group(0) @binding(10) var<storage,read> reflectionTargets:array<vec4<f32>>;
fn registeredTarget(primitive:u32)->u32{
 if(TARGET_CANDIDATES==0u || primitive>=u32(reflectionTargets[0].z)){return 0xffffffffu;}
 let base=u32(reflectionTargets[0].y);let code=u32(reflectionTargets[base+primitive/4u][primitive%4u]);
 return select(0xffffffffu,code-1u,code>0u);
}
fn targetPairSupported(id:u32,light:u32,receiver:vec3<f32>)->bool{
 if(id>=u32(reflectionTargets[0].x) || light>=u32(state.environment.w)){return false;}
 let source=state.lights[light];if(source.w<=EPSILON){return false;}
 let p=reflectionTargets[1u+3u*id];let shape=reflectionTargets[2u+3u*id];
 if(p.w>0.5){return distance(receiver,p.xyz)>shape.x+EPSILON && distance(source.xyz,p.xyz)>shape.x+source.w+2.0*EPSILON;}
 let dx=dot(receiver-p.xyz,shape.xyz);let dl=dot(source.xyz-p.xyz,shape.xyz);
 return abs(dx)>EPSILON && dx*dl>0.0 && abs(dl)>source.w+EPSILON;
}
fn suppressReflectedLight(seenDiffuse:bool,depth:u32,primitive:u32,light:u32,receiver:vec3<f32>)->bool{
 if(TARGET_CANDIDATES==0u || !seenDiffuse || light>=u32(state.environment.w) || state.lights[light].w<=EPSILON){return false;}
 if(depth>=2u){return SUPPRESS_CHAINS;}
 return depth==1u && (SUPPRESS_UNTARGETED || targetPairSupported(registeredTarget(primitive),light,receiver));
}
// Validate both legs against original geometry and all finite emitters.
fn connectionMirror(origin:vec3<f32>,direction:vec3<f32>,id:u32)->Hit{
 let hit=closest(origin,direction,1e20);
 if(hit.triangle==0xffffffffu || registeredTarget(hit.triangle)!=id || emitterHit(origin,direction,hit.distance,0xffffffffu).w<hit.distance){return Hit(1e20,0xffffffffu,vec2<f32>(0));}
 return hit;
}
fn connectionVisible(actual:Surface,outgoing:vec3<f32>,light:u32)->bool{
 let origin=offsetOrigin(actual,outgoing);let source=state.lights[light];
 let emitter=emitterSphere(origin,outgoing,source.xyz,source.w,max(state.powers[light].xyz,vec3<f32>(0)),1e20);
 if(emitter.w>=1e20 || all(emitter.xyz<=vec3<f32>(0))){return false;}
 return !occluded(origin,outgoing,emitter.w-EPSILON) && emitterHit(origin,outgoing,emitter.w,light).w>=emitter.w;
}
struct SphereConnection { position:vec3<f32>, normal:vec3<f32>, valid:bool }
fn sphereConnection(x:vec3<f32>,z:vec3<f32>,c:vec3<f32>,r:f32)->SphereConnection {
 var result:SphereConnection;
 let dx=x-c;let dz=z-c;let a=length(dx);let b=length(dz);
 if(a<=r+EPSILON || b<=r+EPSILON) { return result; }
 let axis=dx/a;let lightAxis=dz/b;let cosine=clamp(dot(axis,lightAxis),-1.0,1.0);
 let phi=acos(cosine);
 var lower=max(0.0,phi-acos(r/b));var upper=min(phi,acos(r/a));
 if(phi>1e-6 && lower>=upper) { return result; }
 var n=axis;
 let lateral=lightAxis-axis*cosine;let lateralLength=length(lateral);
 if(lateralLength>1e-6) {
  let tangent=lateral/lateralLength;
  for(var iteration=0u;iteration<24u;iteration++) {
   let theta=(lower+upper)*.5;
   let pa=sqrt(max(1e-12,a*a+r*r-2.0*a*r*cos(theta)));
   let pb=sqrt(max(1e-12,b*b+r*r-2.0*b*r*cos(phi-theta)));
   let derivative=a*sin(theta)/pa-b*sin(phi-theta)/pb;
   if(derivative>0.0) { upper=theta; } else { lower=theta; }
  }
  let theta=(lower+upper)*.5;n=normalize(axis*cos(theta)+tangent*sin(theta));
 } else if(cosine<0.0) { return result; }
 // Refine using vector arithmetic: native trig accuracy can dominate bisection error.
 for(var refinement=0u;refinement<3u;refinement++) {
  let p=c+r*n;let du=x-p;let dv=z-p;let u=normalize(du);let v=normalize(dv);
  let tangent=lightAxis-n*dot(n,lightAxis);let tangentLength=length(tangent);
  if(tangentLength<1e-7) { break; }
  let t=tangent/tangentLength;let lambda=dot(n,u+v);
  let h=r*((1.0-dot(t,u)*dot(t,u))/length(du)+(1.0-dot(t,v)*dot(t,v))/length(dv))+lambda;
  if(h<=1e-8) { return result; }
  n=normalize(n+t*(dot(t,u+v)/h));
 }
 let p=c+r*n;let u=normalize(x-p);let v=normalize(z-p);
 if(dot(n,u)<=1e-6 || dot(n,v)<=1e-6 || length(reflect(-u,n)-v)>2e-4) { return result; }
 result.position=p;result.normal=n;result.valid=true;return result;
}
fn sphereJacobian(x:vec3<f32>,z:vec3<f32>,p:vec3<f32>,n:vec3<f32>,r:f32,e1:vec3<f32>,e2:vec3<f32>)->f32 {
 let a=length(x-p);let b=length(z-p);let u=(x-p)/a;let v=(z-p)/b;
 let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(n.y)>.9);
 let t=normalize(cross(helper,n));let s=cross(n,t);
 let lambda=dot(n,u+v);
 let htt=(1.0-dot(t,u)*dot(t,u))/a+(1.0-dot(t,v)*dot(t,v))/b+lambda/r;
 let hss=(1.0-dot(s,u)*dot(s,u))/a+(1.0-dot(s,v)*dot(s,v))/b+lambda/r;
 let hts= -dot(t,u)*dot(s,u)/a-dot(t,v)*dot(s,v)/b;
 let determinant=htt*hss-hts*hts;
 if(determinant<=1e-12 || lambda<=0.0) { return 0.0; }
 let f1=(e1-v*dot(v,e1))/b;let f2=(e2-v*dot(v,e2))/b;
 let p1=t*((hss*dot(t,f1)-hts*dot(s,f1))/determinant)+s*((htt*dot(s,f1)-hts*dot(t,f1))/determinant);
 let p2=t*((hss*dot(t,f2)-hts*dot(s,f2))/determinant)+s*((htt*dot(s,f2)-hts*dot(t,f2))/determinant);
 let w1=(p1-u*dot(u,p1))/a;let w2=(p2-u*dot(u,p2))/a;
 return abs(dot(-u,cross(w1,w2)));
}

fn planeConnection(receiver:Surface,id:u32,light:u32,uv:vec2<f32>)->vec3<f32>{
 let p=reflectionTargets[1u+3u*id].xyz;var n=reflectionTargets[2u+3u*id].xyz;
 let origin=offsetOrigin(receiver,receiver.normal);var dx=dot(origin-p,n);if(dx<0.0){n=-n;dx=-dx;}
 let sample=sampleLight(origin-2.0*dx*n,state.lights[light],max(state.powers[light].xyz,vec3<f32>(0)),uv.x,uv.y);
 if(sample.distance<=2.0*EPSILON){return vec3<f32>(0);}
 let direction=normalize(reflect(sample.direction,n));let cosine=max(dot(receiver.normal,direction),0.0);let denominator=dot(direction,n);
 if(cosine<=0.0 || denominator>=-1e-6){return vec3<f32>(0);}
 let distance=-dx/denominator;if(distance<=EPSILON || distance>=sample.distance){return vec3<f32>(0);}
 let hit=connectionMirror(origin,direction,id);if(hit.triangle==0xffffffffu){return vec3<f32>(0);}
 let actual=surfaceAt(hit,origin,direction);let outgoing=mirrorDirection(actual,direction);
 if(!connectionVisible(actual,outgoing,light)){return vec3<f32>(0);}
 return surfaceWeights(actual,hit.triangle,direction).mirror*sample.radianceOverPdf*cosine;
}
fn ballConnection(receiver:Surface,id:u32,light:u32,uv:vec2<f32>)->vec3<f32>{
 let p=reflectionTargets[1u+3u*id].xyz;let r=reflectionTargets[2u+3u*id].x;let source=state.lights[light];
 let nz=1.0-2.0*uv.x;let radial=sqrt(max(0.0,1.0-nz*nz));let angle=2.0*PI*uv.y;
 let emitterNormal=vec3<f32>(radial*cos(angle),radial*sin(angle),nz);let z=source.xyz+source.w*emitterNormal;
 let origin=offsetOrigin(receiver,receiver.normal);let solution=sphereConnection(origin,z,p,r);
 if(!solution.valid || dot(emitterNormal,solution.position-z)<=0.0){return vec3<f32>(0);}
 let direction=normalize(solution.position-origin);let cosine=max(dot(receiver.normal,direction),0.0);if(cosine<=0.0){return vec3<f32>(0);}
 let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(emitterNormal.y)>.9);
 let e1=normalize(cross(helper,emitterNormal));let e2=cross(emitterNormal,e1);
 let jacobian=sphereJacobian(origin,z,solution.position,solution.normal,r,e1,e2);
 if(!(jacobian>0.0 && jacobian<=1e12)){return vec3<f32>(0);}
 let hit=connectionMirror(origin,direction,id);if(hit.triangle==0xffffffffu){return vec3<f32>(0);}
 let actual=surfaceAt(hit,origin,direction);let outgoing=mirrorDirection(actual,direction);
 if(length(outgoing-normalize(z-actual.position))>5e-4 || !connectionVisible(actual,outgoing,light)){return vec3<f32>(0);}
 return surfaceWeights(actual,hit.triangle,direction).mirror*(4.0*max(state.powers[light].xyz,vec3<f32>(0)))*jacobian*cosine;
}
fn targetedLighting(receiver:Surface,diffuse:vec3<f32>,pixel:u32,bounce:u32)->vec3<f32>{
 if(TARGET_CANDIDATES==0u || bounce+2u>=state.options.x || !any(diffuse>vec3<f32>(0))){return vec3<f32>(0);}
 let count=u32(reflectionTargets[0].x);let lights=u32(state.environment.w);if(count==0u || lights==0u){return vec3<f32>(0);}
 var sum=vec3<f32>(0);
 for(var k=0u;k<TARGET_CANDIDATES;k++){
  let id=min(u32(random(pixel,state.size.w,bounce,80u+4u*k)*f32(count)),count-1u);
  let light=min(u32(random(pixel,state.size.w,bounce,81u+4u*k)*f32(lights)),lights-1u);
  if(!targetPairSupported(id,light,receiver.position)){continue;}
  let uv=vec2<f32>(random(pixel,state.size.w,bounce,82u+4u*k),random(pixel,state.size.w,bounce,83u+4u*k));
  if(reflectionTargets[1u+3u*id].w>0.5){sum+=ballConnection(receiver,id,light,uv);}else{sum+=planeConnection(receiver,id,light,uv);}
 }
 return diffuse/PI*sum*(f32(count*lights)/f32(TARGET_CANDIDATES));
}
`;
