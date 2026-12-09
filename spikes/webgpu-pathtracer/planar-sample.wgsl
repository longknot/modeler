// Shared virtual-light connection; callers choose their estimator and shadow convention.
fn reflectPoint(p:vec3<f32>,q:vec3<f32>,n:vec3<f32>)->vec3<f32>{return p-2.0*n*dot(p-q,n);}
fn finiteMirror(origin:vec3<f32>,direction:vec3<f32>,first:u32,last:u32,limit:f32,visibility:bool)->Hit{
 if(visibility){return closest(origin,direction,limit);}
 var hit=Hit(limit,0xffffffffu,vec2<f32>(0));
 for(var i=first;i<=last;i++){if(u32(triangles[i].a.normal.w)==1u){hit=intersectTriangle(i,origin,direction,hit);}}
 return hit;
}
struct PlanarLightSample {direction:vec3<f32>,contribution:vec3<f32>,valid:bool}
fn planarLightSample(origin:vec3<f32>,normal:vec3<f32>,plane:vec4<f32>,mirror:vec4<f32>,uv:vec2<f32>,visibility:bool)->PlanarLightSample{
 var result:PlanarLightSample;let n=mirror.xyz;let first=u32(plane.w);let last=u32(mirror.w);
 let reflected=reflectPoint(origin,plane.xyz,n);let light=sampleLight(reflected,uv.x,uv.y);
 let direction=reflect(light.direction,n);let cosine=dot(normal,direction);let denominator=dot(direction,n);
 if(cosine<=0.0||abs(denominator)<1e-8||light.distance<=2.0*EPSILON){return result;}
 let distance=dot(plane.xyz-origin,n)/denominator;
 if(distance<=EPSILON||distance>=light.distance-2.0*EPSILON){return result;}
 let hit=finiteMirror(origin,direction,first,last,distance+4.0*EPSILON,visibility);
 if(hit.triangle<first||hit.triangle>last||hit.triangle==0xffffffffu||abs(hit.distance-distance)>4.0*EPSILON){return result;}
 let surface=surfaceAt(hit,origin,direction);
 if(surface.material!=1u||abs(dot(surface.position-plane.xyz,n))>8.0*EPSILON){return result;}
 let outgoing=reflect(direction,n);
 if(visibility&&occluded(offsetOrigin(surface,outgoing),outgoing,light.distance-distance-2.0*EPSILON)){return result;}
 result.direction=direction;result.contribution=surface.albedo*light.radianceOverPdf*cosine;result.valid=true;return result;
}
