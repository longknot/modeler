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
fn sphereTargetSupported(c:vec3<f32>,r:f32)->bool {
 return state.lightPosition.w>EPSILON && distance(c,state.lightPosition.xyz)>r+state.lightPosition.w+2.0*EPSILON;
}
fn sphereLightConnection(receiver:Surface,centre:vec3<f32>,r:f32,primitive:u32,uv:vec2<f32>)->PlanarLightSample {
 var result:PlanarLightSample;
 if(!sphereTargetSupported(centre,r)) { return result; }
 let nz=1.0-2.0*uv.x;let radial=sqrt(max(0.0,1.0-nz*nz));let angle=2.0*PI*uv.y;
 let emitterNormal=vec3<f32>(radial*cos(angle),radial*sin(angle),nz);
 let z=state.lightPosition.xyz+state.lightPosition.w*emitterNormal;
 let origin=offsetOrigin(receiver,receiver.normal);
 let solution=sphereConnection(origin,z,centre,r);
 if(!solution.valid || dot(emitterNormal,solution.position-z)<=0.0) { return result; }
 let direction=normalize(solution.position-origin);let cosine=dot(receiver.normal,direction);
 if(cosine<=0.0) { return result; }
 let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(emitterNormal.y)>.9);
 let e1=normalize(cross(helper,emitterNormal));let e2=cross(emitterNormal,e1);
 let jacobian=sphereJacobian(origin,z,solution.position,solution.normal,r,e1,e2);
 if(jacobian<=0.0) { return result; }
 let hit=closest(origin,direction,1e20);
 if(hit.triangle!=primitive) { return result; }
 let actual=surfaceAt(hit,origin,direction);let outgoing=normalize(z-actual.position);
 if(length(reflect(direction,actual.geometricNormal)-outgoing)>5e-4) { return result; }
 if(occluded(offsetOrigin(actual,outgoing),outgoing,distance(actual.position,z)-2.0*EPSILON)) { return result; }
 result.direction=direction;result.contribution=actual.albedo*(4.0*state.lightColor.xyz)*jacobian*cosine;
 result.valid=true;return result;
}
