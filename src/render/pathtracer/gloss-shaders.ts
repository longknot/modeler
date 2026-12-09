export const GLOSS_SHADER = /* wgsl */ `
fn roughAlpha(primitive:u32)->f32{
 let id=attributes[primitive].w;if(id==0xffffffffu){return 0.0;}
 let g=materials[id*3u+2u].x;if(g==1.0){return 0.0;}
 return max(.001,(1.0-g)*(1.0-g));
}
fn ggxD(nh:f32,a:f32)->f32{let a2=a*a;let d=(1.0-nh*nh)+a2*nh*nh;return a2/(PI*d*d);}
fn ggxLambda(c:f32,a:f32)->f32{let c2=max(c*c,1e-12);return .5*(sqrt(1.0+a*a*max(0.0,1.0-c2)/c2)-1.0);}
fn ggxG(nv:f32,nl:f32,a:f32)->f32{return 1.0/(1.0+ggxLambda(nv,a)+ggxLambda(nl,a));}
fn glossF(surface:Surface,primitive:u32,c:f32)->vec3<f32>{
 let id=attributes[primitive].w;return reflectionWeights(surface.albedo,materials[id*3u].w,materials[id*3u+1u].w,c).mirror;
}
fn glossyBrdf(surface:Surface,primitive:u32,incoming:vec3<f32>,light:vec3<f32>)->vec3<f32>{
 let a=roughAlpha(primitive);let nv=dot(surface.normal,-incoming);let nl=dot(surface.normal,light);
 if(a==0.0 || nv<=1e-6 || nl<=1e-6 || dot(light,surface.geometricNormal)*select(-1.0,1.0,surface.frontFacing)<=0.0){return vec3<f32>(0);}
 let sum=light-incoming;if(dot(sum,sum)<1e-12){return vec3<f32>(0);}
 let h=normalize(sum);let nh=max(0.0,dot(surface.normal,h));let vh=max(0.0,dot(-incoming,h));
 return glossF(surface,primitive,vh)*(ggxD(nh,a)*ggxG(nv,nl,a)/(4.0*nv*nl));
}
fn sampleSurface(surface:Surface,primitive:u32,incoming:vec3<f32>,weights:ReflectionWeights,u:f32,v:f32,choice:f32)->Scatter{
 let id=attributes[primitive].w;
 if(id!=0xffffffffu && materials[id*3u+2u].y>0.0){return sampleGlass(surface,incoming,materials[id*3u+2u].z,materials[id*3u+2u].y,u,v,choice);}
 let a=roughAlpha(primitive);if(a==0.0){return sampleMixture(surface,incoming,weights,u,v,choice);}
 let f=max(weights.mirror.x,max(weights.mirror.y,weights.mirror.z));let d=max(weights.diffuse.x,max(weights.diffuse.y,weights.diffuse.z));
 var q=1.0;if(d>0.0){q=clamp(f/(f+d),.05,.95);}
 if(choice>=q){let s=sampleDiffuse(surface,u,v);return Scatter(s.direction,weights.diffuse/(1.0-q),s.pdf*(1.0-q),0u);}
 let cosine=sqrt((1.0-u)/(1.0+(a*a-1.0)*u));let sine=sqrt(max(0.0,1.0-cosine*cosine));let angle=2.0*PI*v;
 let helper=select(vec3<f32>(0,1,0),vec3<f32>(1,0,0),abs(surface.normal.y)>.9);
 let tangent=normalize(cross(helper,surface.normal));let h=normalize(surface.normal*cosine+(tangent*cos(angle)+cross(surface.normal,tangent)*sin(angle))*sine);
 let direction=normalize(reflect(incoming,h));let nv=dot(surface.normal,-incoming);let nl=dot(surface.normal,direction);let vh=dot(-incoming,h);
 if(nv<=1e-6 || nl<=1e-6 || vh<=1e-6 || cosine<=1e-6 || dot(direction,surface.geometricNormal)*select(-1.0,1.0,surface.frontFacing)<=0.0){return Scatter(direction,vec3<f32>(0),0.0,2u);}
 let pdf=ggxD(cosine,a)*cosine/(4.0*vh);
 return Scatter(direction,glossF(surface,primitive,vh)*(ggxG(nv,nl,a)*vh/(nv*cosine*q)),pdf*q,2u);
}
`;
