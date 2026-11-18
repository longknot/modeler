import type { ShaderSources } from './types.js';

export const DEFAULT_SHADERS: ShaderSources = {
  vertex: `#version 300 es
precision highp float;

in vec4 aPosition;
in vec3 aNormal;
in vec4 aWeight;
in vec4 aColor;
in uint aBone;

uniform mat4 uPMatrix;
uniform mat4 uBoneMatrix[32];
uniform vec3 uCameraPos;

out vec3 vNormal;
out vec3 vWorldPosition;
out vec4 vColor;
out vec4 vWeight;
out vec3 vCameraPos;

void main() {
  mat4 bone = uBoneMatrix[int(aBone)];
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
precision mediump float;

in vec3 vNormal;
in vec3 vWorldPosition;
in vec4 vColor;
in vec4 vWeight;
in vec3 vCameraPos;

uniform vec3 uLightPosition[4];
uniform vec3 uLightColor[4];
uniform int uLightCount;

out vec4 outColor;

vec3 hsv2rgb(vec3 c) {
  vec3 p = abs(fract(c.xxx + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0);
  return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y);
}

void main() {
  // Phong shading with a weight-driven hue rotation.
  float normalLength = length(vNormal);
  vec3 normal = normalLength > 0.0 ? vNormal / normalLength : vec3(0.0);
  if (!gl_FrontFacing) {
    normal = -normal;
  }
  vec3 hue = hsv2rgb(vec3(fract(vWeight.x), 0.65, 1.0));
  vec3 base = vColor.rgb * hue;
  vec3 color = base * 0.15;
  vec3 viewDir = normalize(vCameraPos - vWorldPosition);
  for (int i = 0; i < 4; i++) {
    if (i >= uLightCount) {
      break;
    }
    vec3 lightDir = normalize(uLightPosition[i] - vWorldPosition);
    float lambertian = max(dot(lightDir, normal), 0.0);
    vec3 reflectDir = reflect(-lightDir, normal);
    float specular = pow(max(dot(reflectDir, viewDir), 0.0), 24.0);
    color += uLightColor[i] * (base * lambertian + vec3(specular));
  }
  outColor = vec4(color, clamp(1.0 + vColor.a, 0.0, 1.0));
}
`,
};
