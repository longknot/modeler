/** Native vertex-color transform in linear working RGB; independent of lighting. */
export function tintColor(
  rgb: readonly number[],
  hue: number,
  light: number,
): [number, number, number] {
  const r = Math.min(1, Math.max(0, rgb[0] ?? 0));
  const g = Math.min(1, Math.max(0, rgb[1] ?? 0));
  const b = Math.min(1, Math.max(0, rgb[2] ?? 0));
  if (hue % 1 === 0 && light === 0) return [r, g, b];
  const high = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const delta = high - low;
  let l = (high + low) * 0.5;
  const saturation = delta > 0 ? delta / Math.max(delta, delta + 2 * Math.min(low, 1 - high)) : 0;
  let h = 0;
  if (delta > 0)
    h = (high === r ? (g - b) / delta : high === g ? (b - r) / delta + 2 : (r - g) / delta + 4) / 6;
  h = (((h + (hue % 1)) % 1) + 1) % 1;
  const adjustment = Math.max(-1, Math.min(1, light));
  l = adjustment >= 0 ? l + (1 - l) * adjustment : l * (1 + adjustment);
  const chroma = (l <= 0.5 ? 2 * l : 2 * (1 - l)) * saturation;
  return [0, 2 / 3, 1 / 3].map((offset) => {
    const phase = (h + offset) % 1;
    const pure = Math.min(1, Math.max(0, Math.abs(phase * 6 - 3) - 1));
    return l + chroma * (pure - 0.5);
  }) as [number, number, number];
}
export const NATIVE_TINT_GLSL = `
vec3 nativeTint(vec3 inputColor, vec2 hl) {
 vec3 rgb=clamp(inputColor,0.0,1.0);
 if(fract(hl.x)==0.0 && hl.y==0.0) return rgb;
 float hi=max(rgb.r,max(rgb.g,rgb.b)),lo=min(rgb.r,min(rgb.g,rgb.b));
 float d=hi-lo,l=(hi+lo)*.5,h=0.0,s=0.0;
 if(d>0.0){s=d/max(d,d+2.0*min(lo,1.0-hi));
  if(hi==rgb.r) h=(rgb.g-rgb.b)/d;
  else if(hi==rgb.g) h=(rgb.b-rgb.r)/d+2.0;
  else h=(rgb.r-rgb.g)/d+4.0; h/=6.0;
 }
 h=fract(h+fract(hl.x));float a=clamp(hl.y,-1.0,1.0);
 l=a>=0.0 ? l+(1.0-l)*a : l*(1.0+a);
 float c=(l<=.5 ? 2.0*l : 2.0*(1.0-l))*s;
 vec3 p=clamp(abs(fract(vec3(h)+vec3(0,2.0/3.0,1.0/3.0))*6.0-3.0)-1.0,0.0,1.0);
 return vec3(l)+c*(p-.5);
}
`;
export const NATIVE_TINT_WGSL = `
fn nativeTint(inputColor:vec3<f32>,hl:vec2<f32>)->vec3<f32>{
 let rgb=clamp(inputColor,vec3<f32>(0),vec3<f32>(1));
 if(fract(hl.x)==0.0 && hl.y==0.0){return rgb;}
 let hi=max(rgb.r,max(rgb.g,rgb.b));let lo=min(rgb.r,min(rgb.g,rgb.b));
 let d=hi-lo;var l=(hi+lo)*.5;var h=0.0;var s=0.0;
 if(d>0.0){s=d/max(d,d+2.0*min(lo,1.0-hi));
  if(hi==rgb.r){h=(rgb.g-rgb.b)/d;}else if(hi==rgb.g){h=(rgb.b-rgb.r)/d+2.0;}else{h=(rgb.r-rgb.g)/d+4.0;}h/=6.0;
 }
 h=fract(h+fract(hl.x));let a=clamp(hl.y,-1.0,1.0);
 if(a>=0.0){l=l+(1.0-l)*a;}else{l=l*(1.0+a);}
 let c=select(2.0*(1.0-l),2.0*l,l<=.5)*s;
 let p=clamp(abs(fract(vec3<f32>(h)+vec3<f32>(0,2.0/3.0,1.0/3.0))*6.0-3.0)-1.0,vec3<f32>(0),vec3<f32>(1));
 return vec3<f32>(l)+c*(p-.5);
}
`;
