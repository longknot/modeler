import { BLUR_PASSES, type ShadowMode, disk } from './shadows.js';

const uniforms = '@group(0) @binding(5) var<uniform> shadow:array<vec4<f32>,6>;';
export function casterWGSL(mode: ShadowMode) {
  const contact = mode === 'contact';
  return `
 ${uniforms}
 @group(0) @binding(1) var<storage,read> bones:array<mat4x4<f32>>;
 struct Caster{
  @builtin(position) clip:vec4<f32>,
  @location(0) delta:vec3<f32>,
  @location(1) @interpolate(flat) id:u32,
 }
 @vertex fn vs(@location(0) p:vec4<f32>,@location(1) bone:u32,@builtin(instance_index) layer:u32)->Caster{
  let world=(bones[bone]*p).xyz;
  var out:Caster;
  out.id=bone;
  ${
    contact
      ? `
   let h=world.y-shadow[0].w;
   out.delta=vec3<f32>(0,h,0);
   let xy=(world.xz-vec2<f32>(.18,.12)*h-shadow[0].xy)/shadow[0].z;
   out.clip=vec4<f32>(2.*xy.x,-2.*xy.y,.99*h/shadow[1].x,1.);
  `
      : `
   let delta=(world-shadow[2u+layer/6u].xyz)/shadow[0][layer/6u];
   out.delta=delta;
   let axis=(layer%6u)/2u;
   let s=select(-1.,1.,layer%2u==0u);
   let d=s*delta[axis];
   let uv=select(select(vec2<f32>(s*delta.x,-delta.y),vec2<f32>(delta.x,s*delta.z),axis==1u),
                 vec2<f32>(-s*delta.z,-delta.y),axis==0u);
   out.clip=vec4<f32>(uv.x,-uv.y,1.0002*d-.0002,d);
  `
  }
  return out;
 }
 @fragment fn fs(v:Caster)->@location(0) vec4<f32>{
  ${
    contact
      ? `
   let h=v.delta.y/shadow[0].z;
   if(h<=.00001 || (shadow[1].w>.5 && v.id==0u)){discard;}
   return exp(-h*vec4<f32>(108.,33.6,10.2,2.76));
  `
      : `
   let depth=floor(65534.*length(v.delta)+.5);
   return vec4<f32>(floor(depth/256.),depth%256.,0.,255.)/255.;
  `
  }
 }`;
}

export const blurWGSL = `
 ${uniforms}
 @group(0) @binding(4) var mask:texture_2d_array<f32>;
 @group(0) @binding(6) var linearFilter:sampler;
 struct Blur {
  @builtin(position) clip:vec4<f32>,
  @location(0) @interpolate(flat) stepWidth:f32,
 }
 @vertex fn vs(@builtin(vertex_index) idx:u32,@builtin(instance_index) stepIndex:u32)->Blur{
  let points=array<vec2<f32>,3>(vec2<f32>(-1,-1),vec2<f32>(3,-1),vec2<f32>(-1,3));
  var v:Blur;
  v.clip=vec4<f32>(points[idx],0,1);
  v.stepWidth=shadow[1].z/.6*pow(1.6,f32(stepIndex)-${BLUR_PASSES - 1}.);
  return v;
 }
 @fragment fn fs(v:Blur)->@location(0) vec4<f32>{
  let uv=v.clip.xy/vec2<f32>(textureDimensions(mask));
  let radii=v.stepWidth*vec4<f32>(.0037,.0105,.026,.0525);
  var result=textureSampleLevel(mask,linearFilter,uv,0,0.)*.36;
  for(var i=0;i<4;i++){
   let a=vec2<f32>(radii[i]);let b=vec2<f32>(a.x,-a.y);
   result[i]+=.16*(textureSampleLevel(mask,linearFilter,uv+a,0,0.)[i]+textureSampleLevel(mask,linearFilter,uv-a,0,0.)[i]+
     textureSampleLevel(mask,linearFilter,uv+b,0,0.)[i]+textureSampleLevel(mask,linearFilter,uv-b,0,0.)[i]);
  }
  return result;
 }`;

export function receiveWGSL(mode?: ShadowMode) {
  if (!mode) return '';
  return `
 ${uniforms}
 @group(0) @binding(4) var shadowMap:${mode === 'contact' ? 'texture_2d_array' : 'texture_cube_array'}<f32>;
 ${
   mode === 'contact'
     ? `
 @group(0) @binding(6) var linearFilter:sampler;
 fn contactFactor(p:vec3<f32>)->f32{
  let uv=(p.xz-shadow[0].xy)/shadow[0].z+.5;
  if(abs(p.y-shadow[0].w)>shadow[0].z*.00001 || any(abs(uv-.5)>vec2<f32>(.5))){return 1.;}
  let coverage=textureSampleLevel(shadowMap,linearFilter,uv,0,0.);
  return exp(-shadow[1].y*dot(coverage,vec4<f32>(1.1,.725,.5125,.4625)));
 }`
     : `
 @group(0) @binding(6) var nearest:sampler;
 fn nearestBlocker(light:u32,ray:vec3<f32>)->f32{
  let rg=textureSampleLevel(shadowMap,nearest,ray,i32(light),0.).rg;
  return dot(rg,vec2<f32>(256.,1.))*(255./65534.)*shadow[0][light];
 }
 fn visibility(light:u32,p:vec3<f32>,normal:vec3<f32>)->f32{
  let d=p-shadow[light+2u].xyz;
  let r=length(d);
  if(r<shadow[0][light]*.00021){return 1.;}
  let ray=d/r;
  let u=normalize(cross(ray,select(vec3<f32>(1,0,0),vec3<f32>(0,1,0),abs(ray.y)<.9)));
  let v=cross(ray,u);
  let slope=abs(dot(ray,normal));
  let bias=shadow[0][light]*.00003+r/f32(textureDimensions(shadowMap).x)*mix(4.,.6,slope);
  let size=min(.24,shadow[1].z*shadow[light+2u].w/r);
  if(size<=0.){return select(1.,1.-shadow[1].y,nearestBlocker(light,ray)<r-bias);}
  var sum=0.;var count=0.;var width=size;
  for(var phase=0;phase<2;phase++){
   ${disk('vec2<f32>')
     .map(
       (tap) => `{
    let sampleRay=normalize(ray+width*(u*${tap}.x+v*${tap}.y));
    let z=nearestBlocker(light,sampleRay);
    let plane=r*clamp(slope/max(abs(dot(normal,sampleRay)),.001),.5,2.);
    if(z<plane-bias && z<shadow[0][light]){
      sum+=z;count+=1.;
    }
   }`,
     )
     .join('\n')}
   if(phase==0){
    if(count==0.){return 1.;}
    width=clamp(size*(r*count/max(sum,.000001)-1.),0.,.24);
    count=0.;
   }
  }
  return 1.-shadow[1].y*count/24.;
 }`
 }`;
}
