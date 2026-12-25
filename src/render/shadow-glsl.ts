import { type ShadowMode, disk } from './shadows.js';

const header = `#version 300 es
precision highp float;
precision highp int;
uniform vec4 shadow[6];
`;
// Use the same non-indexed VAO and bone texture as the visible draw.
export function casterGLSL(mode: ShadowMode) {
  const contact = mode === 'contact';
  return {
    vertex: `${header}
 layout(location=0) in vec4 aPosition;
 layout(location=4) in uint aBone;
 uniform highp sampler2D uBoneTexture;
 uniform int layer;
 out vec3 delta;
 flat out uint id;
 void main(){
  int offset=int(aBone)*4, width=textureSize(uBoneTexture,0).x;
  ivec2 p=ivec2(offset%width,offset/width);
  mat4 bone=mat4(texelFetch(uBoneTexture,p,0),texelFetch(uBoneTexture,p+ivec2(1,0),0),texelFetch(uBoneTexture,p+ivec2(2,0),0),texelFetch(uBoneTexture,p+ivec2(3,0),0));
  vec3 world=(bone*aPosition).xyz;
  id=aBone;
  ${
    contact
      ? `
   float h=world.y-shadow[0].w;
   delta=vec3(0,h,0);
   vec2 xy=(world.xz-vec2(.18,.12)*h-shadow[0].xy)/shadow[0].z;
   gl_Position=vec4(2.*xy,1.98*h/shadow[1].x-1.,1.);
  `
      : `
   delta=(world-shadow[2+layer/6].xyz)/shadow[0][layer/6];
   int axis=(layer%6)/2;
   float s=layer%2==0?1.:-1.;
   float d=s*delta[axis];
   vec2 uv=axis==0?vec2(-s*delta.z,-delta.y):
     (axis==1?vec2(delta.x,s*delta.z):vec2(s*delta.x,-delta.y));
   gl_Position=vec4(uv,1.0004*d-.0004,d);
  `
  }
 }`,
    fragment: `${header}
 in vec3 delta;
 flat in uint id;
 out vec4 result;
 void main(){
  ${
    contact
      ? `
   float h=delta.y/shadow[0].z;
   if(h<=.00001 || (shadow[1].w>.5 && id==0u)) discard;
   result=exp(-h*vec4(108.,33.6,10.2,2.76));
  `
      : `
   float depth=floor(65534.*length(delta)+.5);
   result=vec4(floor(depth/256.),mod(depth,256.),0.,255.)/255.;
  `
  }
 }`,
  };
}

// Repeated widening taps convolve four scales in parallel. Each pass reads
// the previous filtered mask, avoiding gaps between the broadest taps.
export const blurGLSL = {
  vertex: `${header}
 out vec2 uv;
 void main(){
  uv=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
  gl_Position=vec4(uv*2.-1.,0.,1.);
 }`,
  fragment: `${header}
 uniform highp sampler2DArray mask;
 uniform float stepWidth;
 in vec2 uv;
 out vec4 result;
 void main(){
  vec4 radii=stepWidth*vec4(.0037,.0105,.026,.0525);
  vec4 sums=texture(mask,vec3(uv,0.))*.36;
  for(int i=0;i<4;i++){
   vec2 a=vec2(radii[i]),b=vec2(a.x,-a.y);
   sums[i]+=.16*(texture(mask,vec3(uv+a,0.))[i]+texture(mask,vec3(uv-a,0.))[i]+
        texture(mask,vec3(uv+b,0.))[i]+texture(mask,vec3(uv-b,0.))[i]);
  }
  result=sums;
 }`,
};

// GLSL ES requires constant sampler indices. Dispatch once for four taps
// and evaluate their receiver-plane tests together.
function sampleGroups() {
  const taps = disk('vec2');
  const groups = [];
  for (let first = 0; first < taps.length; first += 4) {
    const rays = taps
      .slice(first, first + 4)
      .map((tap, i) => `vec3 d${i}=normalize(ray+width*(u*${tap}.x+v*${tap}.y));`);
    groups.push(`{
      ${rays.join('\n')}
      vec4 z=blockers(light,d0,d1,d2,d3);
      vec4 cosines=vec4(dot(normal,d0),dot(normal,d1),dot(normal,d2),dot(normal,d3));
      vec4 plane=r*clamp(slope/max(abs(cosines),vec4(.001)),.5,2.);
      vec4 hit=vec4(lessThan(z,min(plane-bias,vec4(shadow[0][light]))));
      count+=dot(hit,vec4(1.));
      sum+=dot(hit,z);
    }`);
  }
  return groups.join('\n');
}

export function receiveGLSL(mode?: ShadowMode) {
  if (!mode) return '';
  return `
 uniform vec4 shadow[6];
 ${mode === 'contact' ? 'uniform highp sampler2DArray shadowMap;' : 'uniform highp samplerCube shadowMap[4];'}
 ${
   mode === 'contact'
     ? `
 float contactFactor(vec3 p){
  vec2 uv=(p.xz-shadow[0].xy)/shadow[0].z+.5;
  if(abs(p.y-shadow[0].w)>shadow[0].z*.00001 || any(greaterThan(abs(uv-.5),vec2(.5))))return 1.;
  vec4 coverage=textureLod(shadowMap,vec3(uv,0.),0.);
  return exp(-shadow[1].y*dot(coverage,vec4(1.1,.725,.5125,.4625)));
 }`
     : `
 float nearestBlocker(int light,vec3 ray){
  vec2 rg;
  if(light==0)rg=textureLod(shadowMap[0],ray,0.).rg;
  else if(light==1)rg=textureLod(shadowMap[1],ray,0.).rg;
  else if(light==2)rg=textureLod(shadowMap[2],ray,0.).rg;
  else rg=textureLod(shadowMap[3],ray,0.).rg;
  return dot(rg,vec2(256.,1.))*(255./65534.)*shadow[0][light];
 }
 vec4 depths(highp samplerCube map,vec3 a,vec3 b,vec3 c,vec3 d){
   vec2 unpackDepth=vec2(256.,1.);
   return vec4(dot(textureLod(map,a,0.).rg,unpackDepth),dot(textureLod(map,b,0.).rg,unpackDepth),
               dot(textureLod(map,c,0.).rg,unpackDepth),dot(textureLod(map,d,0.).rg,unpackDepth));
 }
 vec4 blockers(int light,vec3 a,vec3 b,vec3 c,vec3 d){
   vec4 z;
   if(light==0)z=depths(shadowMap[0],a,b,c,d);
   else if(light==1)z=depths(shadowMap[1],a,b,c,d);
   else if(light==2)z=depths(shadowMap[2],a,b,c,d);
   else z=depths(shadowMap[3],a,b,c,d);
   return z*(255./65534.)*shadow[0][light];
 }
 float visibility(int light,vec3 p,vec3 normal){
  vec3 d=p-shadow[light+2].xyz;
  float r=length(d);
  if(r<shadow[0][light]*.00021)return 1.;
  vec3 ray=d/r;
  vec3 u=normalize(cross(ray,abs(ray.y)<.9?vec3(0,1,0):vec3(1,0,0)));
  vec3 v=cross(ray,u);
  float slope=abs(dot(ray,normal));
  float bias=shadow[0][light]*.00003+r/float(textureSize(shadowMap[0],0).x)*mix(4.,.6,slope);
  float size=min(.24,shadow[1].z*shadow[light+2].w/r);
  if(size<=0.)return nearestBlocker(light,ray)<r-bias?1.-shadow[1].y:1.;
  float sum=0.,count=0.,width=size;
  for(int phase=0;phase<2;phase++){
   ${sampleGroups()}
   if(phase==0){
    if(count==0.)return 1.;
    width=clamp(size*(r*count/max(sum,.000001)-1.),0.,.24);
    count=0.;
   }
  }
  return 1.-shadow[1].y*count/24.;
 }`
 }`;
}
