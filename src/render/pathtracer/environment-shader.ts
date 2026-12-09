export const CONSTANT_ENVIRONMENT_SHADER = `
fn environmentRadiance(direction:vec3<f32>)->vec3<f32>{return state.environment.xyz;}
`;

// Store float bit patterns in an integer texture: full HDR precision without
// optional float32-filterable support. Four textureLoad calls filter explicitly.
export const MAPPED_ENVIRONMENT_SHADER = `
override ENVIRONMENT_INTENSITY:f32=1.0;
override ENVIRONMENT_ROTATION:f32=0.0;
@group(0) @binding(11) var environmentImage:texture_2d<u32>;
fn environmentTexel(x:i32,y:i32,size:vec2<i32>)->vec3<f32>{
 let wrapped=((x%size.x)+size.x)%size.x;
 return bitcast<vec4<f32>>(textureLoad(environmentImage,vec2<i32>(wrapped,clamp(y,0,size.y-1)),0)).xyz;
}
fn environmentRadiance(direction:vec3<f32>)->vec3<f32>{
 var longitude=0.0;
 if(direction.x!=0.0 || direction.z!=0.0){longitude=atan2(direction.z,direction.x);}
 let u=fract(longitude/(2.0*PI)+0.5+ENVIRONMENT_ROTATION/(2.0*PI));
 let v=acos(clamp(direction.y,-1.0,1.0))/PI;
 let size=vec2<i32>(textureDimensions(environmentImage));
 let point=vec2<f32>(u,v)*vec2<f32>(size)-0.5;
 let lower=vec2<i32>(floor(point));let f=fract(point);
 let top=mix(environmentTexel(lower.x,lower.y,size),environmentTexel(lower.x+1,lower.y,size),f.x);
 let bottom=mix(environmentTexel(lower.x,lower.y+1,size),environmentTexel(lower.x+1,lower.y+1,size),f.x);
 return mix(top,bottom,f.y)*ENVIRONMENT_INTENSITY;
}
`;
