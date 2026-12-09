// Appended only to pyramid modules. Legacy shader strings stay unchanged.
struct HemiPyramidGrid { samples:array<vec4<f32>,256> }
@group(1) @binding(5) var<uniform> hemiPyramidGrid:HemiPyramidGrid;
fn hemiPyramidBasis(n:vec3<f32>)->mat3x3<f32>{
 let b=hemiBasis(n);let c=0.9238795325;let s=0.3826834324;
 return mat3x3<f32>(b[0]*c+b[1]*s,b[1]*c-b[0]*s,n);
}
@vertex fn hemiPyramidVertex(@builtin(vertex_index) vertex:u32,@builtin(instance_index) instance:u32)->HemiVertex{
 let tileIndex=instance/4u;let receiver=hemiParameters.batch.x+tileIndex;let hit=hemiReceivers[receiver];
 var out=HemiVertex(vec4<f32>(2,2,2,1),tileIndex,vertex/3u,receiver,array<f32,6>(-1,-1,-1,-1,-1,-1));
 if(hit.position.w==0.0||u32(hit.normal.w)+1u>=state.options.x){return out;}
 let piece=hemiPatches[vertex/3u];var world=piece.a.xyz;
 if(vertex%3u==1u){world=piece.b.xyz;}else if(vertex%3u==2u){world=piece.c.xyz;}
 let origin=hit.position.xyz+hit.geometric.xyz*select(-1.0,1.0,dot(hit.geometric.xyz,hit.normal.xyz)>=0.0)*4.0*EPSILON;
 let d=transpose(hemiPyramidBasis(hit.normal.xyz))*(world-origin);
 let face=instance%4u;let sx=select(-1.0,1.0,(face&1u)!=0u);let sy=select(-1.0,1.0,(face&2u)!=0u);
 let w=sx*d.x+sy*d.y+d.z;let numerator=vec2<f32>(d.x+d.y,d.x-d.y);
 let grid=vec2<f32>(hemiParameters.atlas.xy);
 let tile=vec2<f32>(f32(tileIndex%hemiParameters.atlas.x),f32(tileIndex/hemiParameters.atlas.x));
 let offset=vec2<f32>(-1.0+2.0*(tile.x+0.5)/grid.x,1.0-2.0*(tile.y+0.5)/grid.y);
 out.clip=vec4<f32>(numerator/grid+offset*w,EPSILON,w);
 // Tiny overlap covers sector seams that pass through hardware sample centers.
 let seam=0.001*w;
 out.clipDistances=array<f32,6>(sx*d.x+seam,sy*d.y+seam,d.z,w-EPSILON,1,1);return out;
}
