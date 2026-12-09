import type { SurfaceMaterial } from '../../materials/index.js';
import { RenderError } from '../types.js';
export function validateGlass(
  materials: readonly SurfaceMaterial[],
  mode: 'ordinary' | 'photon' | 'targets' | 'normal-maps' = 'ordinary',
): void {
  for (const m of materials) {
    if (m.transmission === 0) continue;
    if (m.glossiness !== 1 || m.metallicity !== 0 || m.ior > 4)
      throw new RenderError('RND-E006', 'Glass requires glossiness 1, metallicity 0 and IOR 1..4');
    if (mode === 'photon' || mode === 'normal-maps')
      throw new RenderError('RND-E006', 'Glass does not support photon mapping or BVH normal maps');
  }
}
export const DIELECTRIC_SHADER = /* wgsl */ `
fn dielectricF(c:f32,eta:f32)->f32{
 if(eta==1.0){return 0.0;}
 let sinT2=eta*eta*max(0.0,1.0-c*c);
 if(sinT2>=1.0){return 1.0;}
 // Artistic override keeps total internal reflection and valid Snell directions.
 if(SUPPRESS_FRESNEL){return 0.0;}
 let ct=sqrt(max(0.0,1.0-sinT2));
 let rs=(eta*c-ct)/(eta*c+ct);let rp=(c-eta*ct)/(c+eta*ct);
 return clamp(.5*(rs*rs+rp*rp),0.0,1.0);
}
fn glassNormal(surface:Surface)->vec3<f32>{return select(-surface.geometricNormal,surface.geometricNormal,surface.frontFacing);}
fn glassF(surface:Surface,incoming:vec3<f32>,ior:f32)->f32{
 let eta=select(ior,1.0/ior,surface.frontFacing);
 return dielectricF(clamp(-dot(incoming,glassNormal(surface)),0.0,1.0),eta);
}
fn sampleGlass(surface:Surface,incoming:vec3<f32>,ior:f32,transmission:f32,u:f32,v:f32,choice:f32)->Scatter{
 let n=glassNormal(surface);let eta=select(ior,1.0/ior,surface.frontFacing);
 let f=glassF(surface,incoming,ior);
 if(choice<f){return Scatter(normalize(reflect(incoming,n)),vec3<f32>(1),f,1u);}
 let t=(1.0-f)*transmission;
 if(choice<f+t){return Scatter(normalize(refract(incoming,n,eta)),vec3<f32>(eta*eta),t,3u);}
 let s=sampleDiffuse(surface,u,v);return Scatter(s.direction,surface.albedo,s.pdf*(1.0-f-t),0u);
}
`;
