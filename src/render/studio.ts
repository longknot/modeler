/** Fixed studio lighting for raster surfaces. Keep the two raster profiles in sync. */
export const STUDIO_WGSL = (pcss: boolean) => `
fn studio(direction:vec3<f32>,gloss:f32)->vec3<f32>{
 let sky=mix(vec3<f32>(.13,.11,.10),vec3<f32>(.64,.74,.92),direction.y*.5+.5);
 let box=max(dot(direction,normalize(vec3<f32>(-.55,.74,.4))),0.0);
 return sky+vec3<f32>(1,.91,.76)*(1.0+gloss*2.0)*pow(box,3.0+gloss*gloss*55.0);
}
fn preview(vertex:Vertex,n:vec3<f32>,eye:vec3<f32>,base:vec3<f32>)->vec3<f32>{
 let metal=vertex.emission.w;
 let gloss=vertex.surface.x;
 let transmission=vertex.surface.y;
 let ior=vertex.surface.z;
 let glass=pow((ior-1.0)/(ior+1.0),2.0);
 let f0=mix(mix(vec3<f32>(vertex.base.w),base,metal),vec3<f32>(glass),transmission);
 let f=f0+(vec3<f32>(1)-f0)*pow(1.0-clamp(dot(eye,n),0.0,1.0),5.0);
 let tint=base*(1.0-metal)*(vec3<f32>(1)-f);
 let diffuse=tint*(1.0-transmission);
 let reflected=reflect(-eye,n);
 var color=vertex.emission.xyz+diffuse*(.25+.15*n.y)+f*studio(reflected,gloss);
 color+=tint*transmission*studio(refract(-eye,n,1.0/ior),gloss);
 for(var i=0u;i<u32(state.count.x);i++){
   let light=safeNormal(state.lightPositions[i].xyz-vertex.world);
   let highlight=pow(max(dot(reflected,light),0.0),2.0+gloss*gloss*126.0);
   color+=${pcss ? 'visibility(i,vertex.world,n)*' : ''}state.lightColors[i].xyz*(diffuse*max(dot(n,light),0.0)+f*highlight);
 }
 return sqrt(vec3<f32>(1)-exp(-max(color,vec3<f32>(0))));
}`;

export const STUDIO_GLSL = (pcss: boolean, palette = false) => `
${palette ? 'flat in' : 'uniform'} vec4 uEmissionMetal;
${palette ? 'flat in' : 'uniform'} vec4 uSurface;
vec3 studio(vec3 direction,float gloss){
 vec3 sky=mix(vec3(.13,.11,.10),vec3(.64,.74,.92),direction.y*.5+.5);
 float box=max(dot(direction,normalize(vec3(-.55,.74,.4))),0.);
 return sky+vec3(1,.91,.76)*(1.+gloss*2.)*pow(box,3.+gloss*gloss*55.);
}
vec3 preview(vec3 base, vec3 n,vec3 eye){
 float metal=uEmissionMetal.w, gloss=uSurface.x, transmission=uSurface.y, ior=uSurface.z;
 float glass=pow((ior-1.)/(ior+1.),2.);
 vec3 f0=mix(mix(vec3(uSurface.w),base,metal),vec3(glass),transmission);
 vec3 f=f0+(1.-f0)*pow(1.-clamp(dot(eye,n),0.,1.),5.);
 vec3 tint=base*(1.-metal)*(1.-f);
 vec3 diffuse=tint*(1.-transmission);
 vec3 reflected=reflect(-eye,n);
 vec3 color=uEmissionMetal.xyz+diffuse*(.25+.15*n.y)+f*studio(reflected,gloss);
 color+=tint*transmission*studio(refract(-eye,n,1./ior),gloss);
 for(int i=0;i<4;i++){
   if(i>=uLightCount) break;
   vec3 delta=uLightPosition[i]-vWorldPosition;
   vec3 light=length(delta)>0. ? normalize(delta) : vec3(0);
   float highlight=pow(max(dot(reflected,light),0.),2.+gloss*gloss*126.);
   color+=${pcss ? 'visibility(i,vWorldPosition,n)*' : ''}uLightColor[i]*(diffuse*max(dot(n,light),0.)+f*highlight);
 }
 return sqrt(1.-exp(-max(color,vec3(0))));
}`;
