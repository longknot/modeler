import { NATIVE_TINT_GLSL } from './color-tints.js';
import { effectGLSL } from './effect-shaders.js';
import type { RasterEffects } from './effects.js';
import { receiveGLSL } from './shadow-glsl.js';
import type { ShadowMode } from './shadows.js';
import { STUDIO_GLSL } from './studio.js';
import type { ShaderSources } from './types.js';
import { PALETTE_SIZE } from './webgl2-palette.js';

import { HDR_GLSL } from './webgl2-environment-shader.js';

export function phongShaders(
  images: boolean,
  preview = false,
  mapped = false,
  mode?: ShadowMode,
  surfaceShader?: string,
  effects?: RasterEffects,
  palette = false,
): ShaderSources {
  const contact = mode === 'contact' ? 'contactFactor(vWorldPosition)*' : '';
  const pcss = mode === 'pcss';
  return {
    vertex: `#version 300 es
precision highp float;
precision highp int;

${mode ? 'layout(location=0) ' : ''}in vec4 aPosition;
in vec3 aNormal;
in vec4 aWeight;
in vec4 aColor;
${mode ? 'layout(location=4) ' : ''}in ${palette ? 'uvec2' : 'uint'} aBone;
${
  palette
    ? `uniform vec4 uPalette[${3 * PALETTE_SIZE}];
flat out vec3 uBaseColor;
flat out vec4 uEmissionMetal;
flat out vec4 uSurface;`
    : ''
}

uniform mat4 uPMatrix;
uniform highp sampler2D uBoneTexture;
uniform vec3 uCameraPos;

out vec3 vNormal;
out vec3 vWorldPosition;
out vec4 vColor;
out vec4 vWeight;
out vec3 vCameraPos;

void main() {
  int offset=int(aBone${palette ? '.x' : ''})*4;
  ${
    palette
      ? `int surfaceOffset=int(aBone.y)*3;
  uBaseColor=uPalette[surfaceOffset].xyz;
  uEmissionMetal=uPalette[surfaceOffset+1];
  uSurface=uPalette[surfaceOffset+2];`
      : ''
  }
  int width=textureSize(uBoneTexture,0).x;
  ivec2 p=ivec2(offset%width,offset/width);
  mat4 bone=mat4(texelFetch(uBoneTexture,p,0),texelFetch(uBoneTexture,p+ivec2(1,0),0),texelFetch(uBoneTexture,p+ivec2(2,0),0),texelFetch(uBoneTexture,p+ivec2(3,0),0));
  vec4 world = bone * aPosition;
  gl_Position = uPMatrix * world;
  vNormal = mat3(bone) * aNormal;
  vWorldPosition = world.xyz;
  vColor = aColor;
  vWeight = aWeight;
  vCameraPos = uCameraPos;
}
`,
    fragment: `#version 300 es
precision highp float;
precision highp int;

in vec3 vNormal;
in vec3 vWorldPosition;
in vec4 vColor;
in vec4 vWeight;
in vec3 vCameraPos;

uniform vec3 uLightPosition[4];
uniform vec3 uLightColor[4];
uniform int uLightCount;

out vec4 outColor;
${palette ? 'flat in vec3 uBaseColor; uniform int uMaterialMode;' : ''}
${
  images
    ? `
uniform highp sampler2D uMaterialImage;
uniform int uMaterialMode;
uniform vec3 uBaseColor;
uniform vec4 uUVTransform;
vec3 encodeSRGB(vec3 rgb) {
  vec3 c = max(rgb, vec3(0.0));
  return mix(1.055 * pow(c,vec3(1.0/2.4)) - 0.055, 12.92*c, lessThanEqual(c,vec3(0.0031308)));
}
`
    : ''
}

${NATIVE_TINT_GLSL}
${receiveGLSL(mode)}
${mapped ? HDR_GLSL(pcss) : preview ? STUDIO_GLSL(pcss, palette) : ''}

${
  surfaceShader || effects?.mirror
    ? `
uniform mat4 uPMatrix;
${effectGLSL(effects)}
uniform float uTime;
// The default false uniform keeps all native bindings active even for constant hooks.
uniform bool uSkipSurfaceShader;
vec3 cameraForward(){
  vec3 dir=vec3(uPMatrix[0].w,uPMatrix[1].w,uPMatrix[2].w);
  return length(dir)>0.?normalize(dir):vec3(0.,0.,1.);
}
${surfaceShader ?? ''}
`
    : ''
}
void main() {
  ${effects?.mirror ? 'if(reflectionPass() && planeDistance(vWorldPosition)<=.0001)discard;' : ''}
  // Native H/L color tint; lighting remains Phong.
  float normalLength = length(vNormal);
  vec3 normal = normalLength > 0.0 ? vNormal / normalLength : vec3(0.0);
  if (!gl_FrontFacing${effects?.mirror ? ' != reflectionPass()' : ''}) {
    normal = -normal;
  }
  vec3 base = nativeTint(vColor.rgb, vWeight.zw);
  ${palette ? 'if (uMaterialMode != 0) base = uBaseColor;' : ''}
  ${
    images
      ? `
  if (uMaterialMode != 0) base = uBaseColor;
  if (uMaterialMode == 2) {
    vec2 uv = vWeight.xy * uUVTransform.xy + uUVTransform.zw;
    base *= texture(uMaterialImage, vec2(uv.x, 1.0 - uv.y)).rgb;
  }
  `
      : ''
  }
  ${
    preview
      ? `if (uMaterialMode != 0) {
    vec3 delta = vCameraPos - vWorldPosition;
    vec3 eye = length(delta)>0. ? normalize(delta) : normal;
    if(dot(normal,eye)<0.) normal=-normal;
    outColor=vec4(${contact}preview(base,normal,eye),clamp(1.+vColor.a,0.,1.));
    ${effects?.mirror ? 'outColor=reflectSurface(outColor,normal);' : ''}
    ${surfaceShader ? 'if(!uSkipSurfaceShader) outColor=shadeSurface(outColor,base,normal,eye);' : ''}
    return;
  }`
      : ''
  }
  ${
    mapped
      ? `outColor = vec4(${contact}shadeHDR(base),uMaterialMode == 0 ? clamp(1.+vColor.a,0.,1.) : 1.);`
      : `  vec3 color = base * 0.15;
  vec3 viewDir = normalize(vCameraPos - vWorldPosition);
  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) {
      break;
    }
    vec3 lightDir = normalize(uLightPosition[i] - vWorldPosition);
    float lambertian = max(dot(lightDir, normal), 0.0);
    vec3 reflectDir = reflect(-lightDir, normal);
    float specular = pow(max(dot(reflectDir, viewDir), 0.0), 24.0);
    color += ${pcss ? 'visibility(i,vWorldPosition,normal)*' : ''}uLightColor[i] * (base * lambertian + vec3(specular));
  }
  ${images ? 'if (uMaterialMode != 0) color = encodeSRGB(color);' : ''}
  outColor = vec4(${contact}color, clamp(1.0 + vColor.a, 0.0, 1.0));`
  }
  ${effects?.mirror ? 'outColor=reflectSurface(outColor,normal);' : ''}
}
`,
  };
}
export const DEFAULT_SHADERS = phongShaders(false);
export const IMAGE_SHADERS = phongShaders(true);
export const PREVIEW_SHADERS = phongShaders(true, true);
export const MAPPED_SHADERS = phongShaders(true, false, true);
