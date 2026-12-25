import { PREFILTER_HEIGHT, PREFILTER_LEVELS } from './environment-lighting.js';

// Manual bilinear filtering keeps full float radiance on devices without
// OES_texture_float_linear. The roughness levels are stacked vertically.
const panorama = `
uniform highp sampler2D uPanorama;
uniform vec3 uEnvironment;
const float PI = 3.141592653589793;
vec3 unit(vec3 v) {
  float m = length(v);
  return m > 0. ? v / m : vec3(0,1,0);
}
vec3 texel(highp sampler2D image, ivec2 p, ivec2 size, int row) {
  int x = (p.x + size.x) % size.x;
  int y = clamp(p.y, 0, size.y-1) + row;
  return texelFetch(image, ivec2(x,y), 0).rgb;
}
vec3 sampleLevel(highp sampler2D image, vec3 direction, int level) {
  float longitude = 0.;
  if (direction.x == 0.) longitude = sign(direction.z) * (.5 * PI);
  else longitude = atan(direction.z,direction.x);
  vec2 uv = vec2(fract((longitude + uEnvironment.y)/(2.*PI)+.5),
                 acos(clamp(direction.y,-1.,1.))/PI);
  ivec2 size = textureSize(image,0);
  int row = 0;
  if (level > 0) {
    size.y = ${PREFILTER_HEIGHT};
    row = (level-1)*size.y;
  }
  vec2 p = uv * vec2(size) - .5;
  ivec2 a = ivec2(floor(p));
  vec2 f = fract(p);
  vec3 top = mix(texel(image,a,size,row),texel(image,a+ivec2(1,0),size,row),f.x);
  vec3 bottom = mix(texel(image,a+ivec2(0,1),size,row),texel(image,a+ivec2(1),size,row),f.x);
  return mix(top,bottom,f.y)*uEnvironment.x;
}
vec3 displayHDR(vec3 radiance) {
  vec3 c = 1. - exp(-max(radiance,vec3(0)));
  return mix(1.055*pow(c,vec3(1./2.4))-.055,12.92*c,lessThanEqual(c,vec3(.0031308)));
}
`;

export const SKY_VERTEX = `#version 300 es
out vec2 ndc;
void main() {
  ndc = gl_VertexID == 0 ? vec2(-1,-1) : gl_VertexID == 1 ? vec2(3,-1) : vec2(-1,3);
  gl_Position = vec4(ndc,1,1);
}`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec2 ndc;
uniform mat4 uInverseProjection;
out vec4 outColor;
${panorama}
void main() {
  vec4 a = uInverseProjection * vec4(ndc,-1,1);
  vec4 b = uInverseProjection * vec4(ndc,1,1);
  outColor = vec4(displayHDR(sampleLevel(uPanorama,unit(b.xyz/b.w-a.xyz/a.w),0)),1);
}`;

// Keep the mapped surface equations paired with webgpu-environment-shader.ts.
export const HDR_GLSL = (pcss: boolean) => `
${panorama}
uniform highp sampler2D uPrefilter;
uniform vec3 uSH[9];
uniform vec4 uEmissionMetal;
uniform vec4 uSurface;
vec3 reflectionLevel(vec3 direction, int level) {
  if (level == 0) return sampleLevel(uPanorama,direction,0);
  return sampleLevel(uPrefilter,direction,level);
}
vec3 diffuseEnvironment(vec3 normal) {
  float c = cos(uEnvironment.y), s = sin(uEnvironment.y);
  vec3 n = vec3(normal.x*c-normal.z*s,normal.y,normal.x*s+normal.z*c);
  vec3 value = uSH[0]*.2820947918 +
    .4886025119*(uSH[1]*n.y + uSH[2]*n.z + uSH[3]*n.x) +
    1.0925484306*(uSH[4]*n.x*n.y + uSH[5]*n.y*n.z + uSH[7]*n.x*n.z) +
    uSH[6]*.3153915653*(3.*n.z*n.z-1.) + uSH[8]*.5462742153*(n.x*n.x-n.y*n.y);
  return max(value,vec3(0))*uEnvironment.x;
}
vec3 shadeHDR(vec3 base) {
  vec3 normal = unit(vNormal);
  if (!gl_FrontFacing) normal = -normal;
  vec3 delta = vCameraPos - vWorldPosition;
  vec3 eye = length(delta)>0. ? unit(delta) : normal;
  if (dot(normal,eye)<0.) normal = -normal;
  vec4 surface = uMaterialMode == 0 ? vec4(1,0,1.5,0) : uSurface;
  vec4 emissionMetal = uMaterialMode == 0 ? vec4(0) : uEmissionMetal;
  float metal = emissionMetal.w, transmission = surface.y, ior = surface.z;
  vec3 opaque = mix(vec3(surface.w),base,metal);
  float glass = pow((ior-1.)/(ior+1.),2.);
  vec3 f0 = mix(opaque,vec3(glass),transmission);
  vec3 f = f0+(1.-f0)*pow(1.-clamp(dot(normal,eye),0.,1.),5.);
  vec3 diffuse = (1.-metal)*(1.-transmission)*(1.-f)*base;
  vec3 direction = unit(reflect(-eye,normal));
  float level = clamp(1.-surface.x,0.,1.)*${PREFILTER_LEVELS}.;
  int lo = int(floor(level));
  vec3 reflected = mix(reflectionLevel(direction,lo),
                       reflectionLevel(direction,min(lo+1,${PREFILTER_LEVELS})),fract(level));
  vec3 radiance = clamp(emissionMetal.rgb,0.,1e6)+diffuse*diffuseEnvironment(normal)+f*reflected;
  if (transmission>0.) {
    vec3 refracted = refract(-eye,normal,gl_FrontFacing ? 1./ior : ior);
    vec3 through = dot(refracted,refracted)<1e-12 ? reflected : sampleLevel(uPanorama,unit(refracted),0);
    radiance += (1.-metal)*transmission*(1.-f)*base*through;
  }
  for(int i=0;i<uLightCount;i++) {
    vec3 d = uLightPosition[i]-vWorldPosition;
    float d2 = dot(d,d);
    vec3 l = d/sqrt(max(d2,1e-12));
    radiance += diffuse/PI*max(dot(normal,l),0.)*${pcss ? 'visibility(i,vWorldPosition,normal)*' : ''}clamp(uLightColor[i],0.,1e6)/max(d2,1e-6);
  }
  return displayHDR(radiance);
}
`;
